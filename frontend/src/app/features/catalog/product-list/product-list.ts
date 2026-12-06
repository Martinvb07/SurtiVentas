import { ActivatedRoute } from '@angular/router';
import { CurrencyPipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { debounceTime, startWith } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { NotificationService } from '../../../core/realtime/notification.service';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { persistedSignal } from '../../../shared/ui/persisted/persisted-signal';
import { TableSkeleton } from '../../../shared/ui/skeleton/table-skeleton';
import { Role } from '../../../core/auth/models/role.enum';
import { CatalogService } from '../catalog.service';
import { Category } from '../models/category.model';
import { Product } from '../models/product.model';
import { ProductForm } from '../product-form/product-form';
import { StockAdjustDialog } from '../stock-adjust-dialog/stock-adjust-dialog';
import { handleListQuery } from '../../../shared/ui/command-palette/list-query';

import { Observable, map } from 'rxjs';
import { ExportMenu } from '../../../shared/export/export-menu';
import { ExportRequest } from '../../../shared/export/export.service';

import { MatTooltipModule } from '@angular/material/tooltip';
import { ScanDialog } from '../../../shared/ui/scan/scan-dialog';
import { LotsDialog } from '../lots-dialog/lots-dialog';

@Component({
  selector: 'app-product-list',
  imports: [
    ExportMenu,
    ReactiveFormsModule,
    CurrencyPipe,
    MatTableModule,
    MatPaginatorModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatProgressBarModule,
    EmptyState,
    TableSkeleton,
    MatTooltipModule,
  ],
  templateUrl: './product-list.html',
  styleUrl: './product-list.scss',
})
export class ProductList {
  /** "Exportar": the product list with stock and price, as filtered. */
  protected readonly exportSource = (): Observable<ExportRequest> => {
    const lowStock = this.lowStockOnly();
    return this.catalogService
      .searchProducts({
        page: 0,
        size: 5000,
        categoryId: this.categoryId(),
        active: true,
        lowStock: lowStock ? true : null,
        search: this.search() || null,
      })
      .pipe(
        map((page) => ({
          title: lowStock ? 'Productos con stock bajo' : 'Productos',
          subtitle: this.categories().find((c) => c.id === this.categoryId())?.name ?? 'Todas las categorías',
          columns: [
            { label: 'SKU' },
            { label: 'Producto' },
            { label: 'Categoría' },
            { label: 'Unidad' },
            { label: 'Precio', type: 'money' as const },
            { label: 'Stock', type: 'number' as const },
            { label: 'Mínimo', type: 'number' as const },
            { label: 'Valor inventario', type: 'money' as const },
          ],
          rows: page.content.map((p) => [
            p.sku,
            p.name,
            p.category?.name ?? '',
            p.unitOfMeasure?.name ?? '',
            p.price,
            p.stock,
            p.minStock,
            p.price * p.stock,
          ]),
          totals: [
            'Total',
            `${page.content.length} productos`,
            '',
            '',
            '',
            page.content.reduce((s, p) => s + p.stock, 0),
            '',
            page.content.reduce((s, p) => s + p.price * p.stock, 0),
          ],
        })),
      );
  };

  private readonly catalogService = inject(CatalogService);
  private readonly authService = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly notifications = inject(NotificationService);

  protected readonly displayedColumns = ['sku', 'name', 'category', 'price', 'stock', 'unit', 'actions'];

  protected readonly searchControl = new FormControl('', { nonNullable: true });
  private readonly search = toSignal(
    this.searchControl.valueChanges.pipe(debounceTime(350), startWith('')),
    { initialValue: '' },
  );

  protected readonly categoryId = persistedSignal<number | null>('products.category', null);
  protected readonly lowStockOnly = persistedSignal('products.lowStock', false);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = persistedSignal('products.pageSize', 20);

  protected readonly categories = signal<Category[]>([]);
  protected readonly products = signal<Product[]>([]);
  protected readonly totalElements = signal(0);
  protected readonly loading = signal(false);

  protected readonly canManageCatalog = computed(() => this.authService.currentUser()?.role === Role.ADMINISTRADOR);
  protected readonly canAdjustStock = computed(() => {
    const role = this.authService.currentUser()?.role;
    return role === Role.ADMINISTRADOR || role === Role.BODEGUERO;
  });

  constructor() {
    handleListQuery({ search: this.searchControl, create: () => this.canManageCatalog() && this.openCreateDialog() });
    // Links like the daily summary's "stock bajo" open the list already filtered.
    if (inject(ActivatedRoute).snapshot.queryParamMap.get('lowStock') === 'true') {
      this.lowStockOnly.set(true);
    }

    this.catalogService.getCategories().subscribe((categories) => this.categories.set(categories));

    // A live stock alert (someone else moved stock) → show the new numbers right away.
    const ringAtStart = this.notifications.ring();
    effect(() => {
      if (this.notifications.ring() === ringAtStart) return;
      const latest = untracked(() => this.notifications.notifications()[0]);
      if (latest?.type.startsWith('STOCK_')) untracked(() => this.refresh());
    });

    effect(() => {
      const params = {
        page: this.pageIndex(),
        size: this.pageSize(),
        categoryId: this.categoryId(),
        active: true,
        lowStock: this.lowStockOnly() ? true : null,
        search: this.search() || null,
      };
      this.loading.set(true);
      this.catalogService.searchProducts(params).subscribe({
        next: (page) => {
          this.products.set(page.content);
          this.totalElements.set(page.totalElements);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
    });
  }

  protected clearFilters(): void {
    this.searchControl.setValue('');
    this.categoryId.set(null);
    this.lowStockOnly.set(false);
    this.pageIndex.set(0);
  }

  protected onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
  }

  protected onCategoryChange(value: number | null): void {
    this.categoryId.set(value);
    this.pageIndex.set(0);
  }

  protected onLowStockChange(checked: boolean): void {
    this.lowStockOnly.set(checked);
    this.pageIndex.set(0);
  }

  protected openCreateDialog(): void {
    const ref = this.dialog.open(ProductForm, {
      width: '520px',
      data: { categories: this.categories() },
    });
    ref.afterClosed().subscribe((created) => {
      if (created) {
        this.refresh();
        this.snackBar.open('Producto creado', 'Cerrar', { duration: 3000 });
      }
    });
  }

  protected openEditDialog(product: Product): void {
    const ref = this.dialog.open(ProductForm, {
      width: '520px',
      data: { product, categories: this.categories() },
    });
    ref.afterClosed().subscribe((updated) => {
      if (updated) {
        this.refresh();
        this.snackBar.open('Producto actualizado', 'Cerrar', { duration: 3000 });
      }
    });
  }

  protected openStockDialog(product: Product): void {
    const ref = this.dialog.open(StockAdjustDialog, { width: '420px', data: { product } });
    ref.afterClosed().subscribe((adjusted) => {
      if (adjusted) {
        this.refresh();
        this.snackBar.open('Stock ajustado', 'Cerrar', { duration: 3000 });
      }
    });
  }

  protected openLots(product: Product): void {
    this.dialog
      .open(LotsDialog, { width: '600px', maxWidth: '96vw', data: { product, canManage: this.canAdjustStock() } })
      .afterClosed()
      .subscribe((changed) => changed && this.refresh());
  }

  /** Camera / USB scanner: finds the product by its barcode (or SKU). */
  protected scan(): void {
    this.dialog
      .open(ScanDialog, { width: '440px', maxWidth: '96vw', data: { title: 'Buscar producto' } })
      .afterClosed()
      .subscribe((code?: string) => {
        if (!code) return;
        this.categoryId.set(null);
        this.lowStockOnly.set(false);
        this.searchControl.setValue(code);
        this.catalogService.lookup(code).subscribe((found) => {
          if (!found.length) {
            this.snackBar.open(`Ningún producto tiene el código ${code}`, 'Cerrar', { duration: 4000 });
          }
        });
      });
  }

  protected deactivate(product: Product): void {
    if (!confirm(`¿Desactivar "${product.name}"? Ya no aparecerá disponible para pedidos.`)) {
      return;
    }
    this.catalogService.deactivateProduct(product.id).subscribe(() => {
      this.refresh();
      this.snackBar.open('Producto desactivado', 'Cerrar', { duration: 3000 });
    });
  }

  private refresh(): void {
    this.pageIndex.update((v) => v);
    this.catalogService
      .searchProducts({
        page: this.pageIndex(),
        size: this.pageSize(),
        categoryId: this.categoryId(),
        active: true,
        lowStock: this.lowStockOnly() ? true : null,
        search: this.search() || null,
      })
      .subscribe((page) => {
        this.products.set(page.content);
        this.totalElements.set(page.totalElements);
      });
  }
}

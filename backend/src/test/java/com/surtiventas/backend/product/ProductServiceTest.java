package com.surtiventas.backend.product;

import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.notification.NotificationService;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.Role;
import com.surtiventas.backend.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
@ExtendWith(MockitoExtension.class)
class ProductServiceTest {

    @Mock
    private ProductRepository productRepository;
    @Mock
    private CategoryRepository categoryRepository;
    @Mock
    private UnitOfMeasureRepository unitOfMeasureRepository;
    @Mock
    private StockMovementRepository stockMovementRepository;
    @Mock
    private ProductBatchRepository productBatchRepository;
    @Mock
    private NotificationService notificationService;

    private ProductService productService;
    private CustomUserDetails actingUser;

    @BeforeEach
    void setUp() {
        productService = new ProductService(productRepository, categoryRepository, unitOfMeasureRepository,
                stockMovementRepository, productBatchRepository, notificationService);

        User user = User.builder().id(1L).email("bodeguero@surtiventas.com").fullName("Bodeguero Uno")
                .role(Role.BODEGUERO).active(true).build();
        actingUser = new CustomUserDetails(user);
    }

    private Product sampleProduct(int stock) {
        return Product.builder().id(10L).sku("SKU-1").name("Arroz 500g").price(BigDecimal.TEN)
                .stock(stock).minStock(5).batchTracked(false).active(true).build();
    }

    @Test
    void adjustStockIncreasesStockAndRecordsMovement() {
        Product product = sampleProduct(20);
        when(productRepository.findWithAssociationsById(10L)).thenReturn(Optional.of(product));
        when(productRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(productRepository.applyStockDelta(10L, 5)).thenReturn(1);
        when(productRepository.findStockById(10L)).thenReturn(25);

        Product result = productService.adjustStock(10L, 5, "Entrada de mercancia", actingUser);

        assertThat(result.getStock()).isEqualTo(25);
    }

    @Test
    void adjustStockRejectsResultingNegativeStock() {
        Product product = sampleProduct(3);
        when(productRepository.findWithAssociationsById(10L)).thenReturn(Optional.of(product));
        when(productRepository.applyStockDelta(10L, -5)).thenReturn(0);
        when(productRepository.findStockById(10L)).thenReturn(3);

        assertThatThrownBy(() -> productService.adjustStock(10L, -5, "Ajuste", actingUser))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("disponible 3");
        verify(stockMovementRepository, never()).save(any());
    }

    @Test
    void adjustStockUsesDatabaseValueNotStaleEntity() {
        // Another biller already sold units since this entity was loaded: the
        // in-memory stock (10) is stale, the database has 1 left.
        Product product = sampleProduct(10);
        when(productRepository.findWithAssociationsById(10L)).thenReturn(Optional.of(product));
        when(productRepository.applyStockDelta(10L, -2)).thenReturn(0);
        when(productRepository.findStockById(10L)).thenReturn(1);

        assertThatThrownBy(() -> productService.adjustStock(10L, -2, "Venta", actingUser))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void isLowStockReflectsStockAtOrBelowMinimum() {
        assertThat(sampleProduct(5).isLowStock()).isTrue();
        assertThat(sampleProduct(6).isLowStock()).isFalse();
    }

    @Test
    void adjustStockAlertsOnceWhenCrossingTheMinimum() {
        Product product = sampleProduct(7);
        when(productRepository.findWithAssociationsById(10L)).thenReturn(Optional.of(product));
        when(productRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(productRepository.applyStockDelta(10L, -3)).thenReturn(1);
        when(productRepository.findStockById(10L)).thenReturn(4);

        productService.adjustStock(10L, -3, "Venta", actingUser);

        verify(notificationService).onLowStock(product);
    }

    @Test
    void adjustStockDoesNotRepeatTheAlertWhenAlreadyLow() {
        Product product = sampleProduct(4);
        when(productRepository.findWithAssociationsById(10L)).thenReturn(Optional.of(product));
        when(productRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(productRepository.applyStockDelta(10L, -1)).thenReturn(1);
        when(productRepository.findStockById(10L)).thenReturn(3);

        productService.adjustStock(10L, -1, "Venta", actingUser);

        verify(notificationService, never()).onLowStock(any());
    }

    private ProductBatch lot(long id, String number, int qty, java.time.LocalDate expiry) {
        return ProductBatch.builder().id(id).batchNumber(number).quantity(qty).receivedQuantity(qty)
                .expirationDate(expiry).build();
    }

    @Test
    void outgoingStockConsumesLotsFirstExpiredFirstOutAndSkipsExpiredOnes() {
        Product product = sampleProduct(30);
        product.setBatchTracked(true);
        java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneId.of("America/Bogota"));
        ProductBatch expired = lot(1L, "L-OLD", 5, today.minusDays(2));
        ProductBatch soon = lot(2L, "L-SOON", 4, today.plusDays(10));
        ProductBatch later = lot(3L, "L-LATER", 20, today.plusDays(90));
        when(productRepository.findWithAssociationsById(10L)).thenReturn(Optional.of(product));
        when(productRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(productRepository.applyStockDelta(10L, -6)).thenReturn(1);
        when(productRepository.findStockById(10L)).thenReturn(24);
        when(productBatchRepository.findAvailable(10L)).thenReturn(List.of(expired, soon, later));

        productService.adjustStock(10L, -6, "Factura", actingUser);

        assertThat(soon.getQuantity()).isZero();
        assertThat(later.getQuantity()).isEqualTo(18);
        assertThat(expired.getQuantity()).isEqualTo(5);
    }

    @Test
    void receivingALotRaisesStockAndAddsToAnExistingLotWithTheSameExpiry() {
        Product product = sampleProduct(10);
        product.setBatchTracked(true);
        java.time.LocalDate expiry = java.time.LocalDate.now().plusMonths(6);
        ProductBatch existing = lot(5L, "L-1", 3, expiry);
        when(productRepository.findWithAssociationsById(10L)).thenReturn(Optional.of(product));
        when(productRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(productRepository.applyStockDelta(10L, 12)).thenReturn(1);
        when(productRepository.findStockById(10L)).thenReturn(22);
        when(productBatchRepository.findByProductIdAndBatchNumber(10L, "L-1")).thenReturn(Optional.of(existing));
        when(productBatchRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        ProductBatch result = productService.receiveLot(10L, " L-1 ", 12, expiry, "OC", actingUser);

        assertThat(result.getQuantity()).isEqualTo(15);
        assertThat(result.getReceivedQuantity()).isEqualTo(15);
        assertThat(product.getStock()).isEqualTo(22);
    }

    @Test
    void sameLotNumberWithADifferentExpiryIsRejected() {
        Product product = sampleProduct(10);
        product.setBatchTracked(true);
        when(productRepository.findWithAssociationsById(10L)).thenReturn(Optional.of(product));
        when(productBatchRepository.findByProductIdAndBatchNumber(10L, "L-1"))
                .thenReturn(Optional.of(lot(5L, "L-1", 3, java.time.LocalDate.now().plusMonths(1))));

        assertThatThrownBy(() -> productService.receiveLot(10L, "L-1", 5,
                java.time.LocalDate.now().plusMonths(2), "OC", actingUser))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void takingStockReportsTheLotsTheUnitsCameFrom() {
        Product product = sampleProduct(10);
        product.setBatchTracked(true);
        java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneId.of("America/Bogota"));
        ProductBatch first = lot(1L, "A-1", 2, today.plusDays(5));
        ProductBatch second = lot(2L, "A-2", 8, today.plusDays(50));
        when(productRepository.findWithAssociationsById(10L)).thenReturn(Optional.of(product));
        when(productRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(productRepository.applyStockDelta(10L, -3)).thenReturn(1);
        when(productRepository.findStockById(10L)).thenReturn(7);
        when(productBatchRepository.findAvailable(10L)).thenReturn(List.of(first, second));

        List<ProductService.FefoPick> picks = productService.takeStock(10L, 3, "Factura", actingUser);

        assertThat(picks).extracting(ProductService.FefoPick::batchNumber).containsExactly("A-1", "A-2");
        assertThat(ProductService.formatPicks(picks))
                .isEqualTo("A-1|2|" + today.plusDays(5) + ";A-2|1|" + today.plusDays(50));
    }
}

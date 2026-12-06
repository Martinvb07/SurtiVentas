package com.surtiventas.backend.inventory;

import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.inventory.dto.InventoryCountResponse;
import com.surtiventas.backend.product.CategoryRepository;
import com.surtiventas.backend.product.Product;
import com.surtiventas.backend.product.ProductRepository;
import com.surtiventas.backend.product.ProductService;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.Role;
import com.surtiventas.backend.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InventoryCountServiceTest {

    @Mock
    private InventoryCountRepository countRepository;
    @Mock
    private ProductRepository productRepository;
    @Mock
    private CategoryRepository categoryRepository;
    @Mock
    private ProductService productService;

    private InventoryCountService service;
    private CustomUserDetails admin;
    private CustomUserDetails warehouse;
    private InventoryCount count;
    private Product rice;
    private Product oil;
    private Product soap;

    @BeforeEach
    void setUp() {
        service = new InventoryCountService(countRepository, productRepository, categoryRepository, productService);
        admin = new CustomUserDetails(User.builder().id(1L).fullName("Admin").role(Role.ADMINISTRADOR).active(true).build());
        warehouse = new CustomUserDetails(User.builder().id(2L).fullName("Bodega").role(Role.BODEGUERO).active(true).build());
        rice = Product.builder().id(1L).sku("ARR-500").barcode("7702001").name("Arroz").price(new BigDecimal("2900")).stock(40).build();
        oil = Product.builder().id(4L).sku("ACE-1L").name("Aceite").price(new BigDecimal("11500")).stock(3).build();
        soap = Product.builder().id(9L).sku("JAB-3").name("Jabón").price(new BigDecimal("6900")).stock(10).build();
        count = InventoryCount.builder().id(7L).countNumber("CF-1").status(InventoryCountStatus.EN_CURSO)
                .scope("Todo el inventario").createdBy(admin.getUser()).build();
        count.addLine(line(rice, 40));
        count.addLine(line(oil, 6));
        count.addLine(line(soap, 10));
        when(countRepository.findDetail(7L)).thenReturn(Optional.of(count));
    }

    private InventoryCountLine line(Product product, int expected) {
        return InventoryCountLine.builder().product(product).expected(expected).unitPrice(product.getPrice()).build();
    }

    @Test
    void scanningByBarcodeOrSkuAddsUnits() {
        service.scan(7L, "7702001", 1, warehouse);
        service.scan(7L, "7702001", 1, warehouse);
        InventoryCountResponse result = service.scan(7L, "arr-500", 10, warehouse);

        assertThat(count.getLines().get(0).getCounted()).isEqualTo(12);
        assertThat(result.countedLines()).isEqualTo(1);
    }

    @Test
    void theWarehouseCountsBlindButTheAdminSeesDifferences() {
        service.record(7L, 1L, 37, warehouse);

        InventoryCountResponse blind = service.get(7L, warehouse);
        assertThat(blind.blind()).isTrue();
        assertThat(blind.lines().get(0).expected()).isNull();
        assertThat(blind.shortageValue()).isNull();

        InventoryCountResponse full = service.get(7L, admin);
        assertThat(full.lines().get(0).difference()).isEqualTo(-3);
        assertThat(full.shortageValue()).isEqualByComparingTo("8700");
    }

    @Test
    void closingPostsTheDifferencesAgainstCurrentStockAndSkipsUncounted() {
        count.getLines().get(0).setCounted(37);   // rice: 3 short
        count.getLines().get(1).setCounted(0);    // oil: 6 short, but only 3 left now (sold while counting)
        when(productRepository.findStockById(1L)).thenReturn(40);
        when(productRepository.findStockById(4L)).thenReturn(3);

        InventoryCountResponse result = service.close(7L, admin);

        verify(productService).adjustStock(eq(1L), eq(-3), anyString(), eq(admin));
        verify(productService).adjustStock(eq(4L), eq(-3), anyString(), eq(admin));
        verify(productService, never()).adjustStock(eq(9L), anyInt(), anyString(), eq(admin));
        assertThat(result.status()).isEqualTo(InventoryCountStatus.CERRADO);
        assertThat(count.getClosedBy()).isEqualTo(admin.getUser());
    }

    @Test
    void aClosedCountCannotBeChanged() {
        count.setStatus(InventoryCountStatus.CERRADO);

        assertThatThrownBy(() -> service.record(7L, 1L, 5, warehouse)).isInstanceOf(ApiException.class);
        verify(productService, never()).adjustStock(anyLong(), anyInt(), anyString(), eq(warehouse));
    }
}

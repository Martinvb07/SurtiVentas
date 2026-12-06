package com.surtiventas.backend.product;

import java.math.BigDecimal;

/** Test bridge to the package-private cost formula. */
public final class ProductServiceAccess {
    private ProductServiceAccess() {
    }

    public static BigDecimal average(Integer stock, String cost, int in, String unitCost) {
        return ProductService.averageCost(stock, cost == null ? null : new BigDecimal(cost), in, new BigDecimal(unitCost));
    }
}

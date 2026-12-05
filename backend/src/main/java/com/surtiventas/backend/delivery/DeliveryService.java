package com.surtiventas.backend.delivery;

import com.surtiventas.backend.billing.Invoice;
import com.surtiventas.backend.billing.InvoiceRepository;
import com.surtiventas.backend.billing.InvoiceService;
import com.surtiventas.backend.billing.PaymentMethod;
import com.surtiventas.backend.billing.dto.RegisterPaymentRequest;
import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.common.exception.ResourceNotFoundException;
import com.surtiventas.backend.delivery.dto.DeliveryForm;
import com.surtiventas.backend.delivery.dto.DeliveryProofResponse;
import com.surtiventas.backend.delivery.dto.DeliveryResultResponse;
import com.surtiventas.backend.delivery.dto.DeliveryStopResponse;
import com.surtiventas.backend.order.OrderRepository;
import com.surtiventas.backend.order.Order;
import com.surtiventas.backend.order.OrderService;
import com.surtiventas.backend.order.OrderStatus;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.Role;
import com.surtiventas.backend.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.util.List;
import java.util.Set;

/**
 * Closing a delivery at the door in one step: the order becomes ENTREGADO, the
 * proof (receiver, photo, signature, GPS) is stored, and what the store paid is
 * registered on the invoice — which settles the order as PAGADO, or leaves the
 * rest in CARTERA_PENDIENTE.
 */
@Service
@RequiredArgsConstructor
public class DeliveryService {

    private static final long MAX_IMAGE_BYTES = 8L * 1024 * 1024;
    private static final Set<String> IMAGE_TYPES = Set.of("image/jpeg", "image/png", "image/webp");

    private final OrderService orderService;
    private final InvoiceService invoiceService;
    private final InvoiceRepository invoiceRepository;
    private final DeliveryProofRepository proofRepository;
    private final OrderRepository orderRepository;

    /** The driver's pending stops (all drivers' for an admin) with what to collect. */
    @Transactional(readOnly = true)
    public List<DeliveryStopResponse> myStops(CustomUserDetails actingUser) {
        User user = actingUser.getUser();
        Long driverId = user.getRole() == Role.CONDUCTOR ? user.getId() : null;
        return orderRepository.findOnRoute(driverId).stream().map(o -> {
            Invoice invoice = invoiceRepository.findByOrderId(o.getId()).orElse(null);
            var c = o.getCustomer();
            return new DeliveryStopResponse(o.getId(), o.getOrderNumber(), c.getId(), c.getStoreName(),
                    c.getOwnerName(), c.getPhone(), c.getAddress(), c.getLatitude(), c.getLongitude(),
                    o.getTotalAmount(), invoice == null ? null : invoice.getInvoiceNumber(),
                    invoice == null ? o.getTotalAmount() : invoice.getBalance());
        }).toList();
    }

    @Transactional
    public DeliveryResultResponse complete(Long orderId, DeliveryForm form, MultipartFile photo,
                                           MultipartFile signature, CustomUserDetails actingUser) {
        User user = actingUser.getUser();
        Order order = orderService.findById(orderId);
        if (order.getStatus() != OrderStatus.ASIGNADO_RUTA) {
            throw new ApiException(HttpStatus.CONFLICT, "Este pedido ya no está en ruta");
        }
        if (user.getRole() == Role.CONDUCTOR
                && (order.getAssignedDriver() == null || !order.getAssignedDriver().getId().equals(user.getId()))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Este pedido está asignado a otro conductor");
        }

        Invoice invoice = invoiceRepository.findByOrderId(orderId)
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "El pedido no tiene factura"));
        BigDecimal amount = form.paymentAmount() == null ? BigDecimal.ZERO : form.paymentAmount();
        if (amount.signum() < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "El valor cobrado no puede ser negativo");
        }
        if (amount.compareTo(invoice.getBalance()) > 0) {
            throw new ApiException(HttpStatus.CONFLICT, "El valor cobrado supera el saldo de la factura");
        }
        PaymentMethod method = form.paymentMethod() == null ? PaymentMethod.EFECTIVO : form.paymentMethod();

        String receiver = blankToNull(form.receivedByName());
        String deliveredNote = receiver == null ? "Entregado" : "Entregado a " + receiver;
        orderService.transition(orderId, OrderStatus.ENTREGADO, deliveredNote, null, actingUser);

        proofRepository.save(DeliveryProof.builder()
                .orderId(orderId)
                .receivedByName(receiver)
                .photo(readImage(photo, "La foto"))
                .photoContentType(photo == null || photo.isEmpty() ? null : photo.getContentType())
                .signature(readImage(signature, "La firma"))
                .latitude(form.latitude())
                .longitude(form.longitude())
                .accuracyMeters(form.accuracyMeters())
                .note(blankToNull(form.note()))
                .deliveredBy(user)
                .build());

        if (amount.signum() > 0) {
            // Moves the order to PAGADO (fully paid) or CARTERA_PENDIENTE (partial).
            invoice = invoiceService.registerPayment(invoice.getId(),
                    new RegisterPaymentRequest(amount, method, form.paymentReference()), actingUser);
        } else if (invoice.getBalance().signum() == 0) {
            orderService.transition(orderId, OrderStatus.PAGADO, "Pagado antes de la entrega", null, actingUser);
        } else {
            orderService.transition(orderId, OrderStatus.CARTERA_PENDIENTE, "Entregado a crédito", null, actingUser);
        }

        Order updated = orderService.findById(orderId);
        return new DeliveryResultResponse(updated.getId(), updated.getOrderNumber(), updated.getStatus(),
                amount, amount.signum() > 0 ? method : null, invoice.getBalance());
    }

    @Transactional(readOnly = true)
    public DeliveryProofResponse getProof(Long orderId) {
        DeliveryProof p = proofRepository.findByOrderId(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("El pedido no tiene prueba de entrega"));
        return new DeliveryProofResponse(p.getOrderId(), p.getReceivedByName(), p.getPhoto() != null,
                p.getSignature() != null, p.getLatitude(), p.getLongitude(), p.getAccuracyMeters(), p.getNote(),
                p.getDeliveredBy().getFullName(), p.getCreatedAt());
    }

    public record ProofImage(byte[] data, String contentType) {
    }

    @Transactional(readOnly = true)
    public ProofImage getPhoto(Long orderId) {
        DeliveryProof p = proofRepository.findByOrderId(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("El pedido no tiene prueba de entrega"));
        if (p.getPhoto() == null) {
            throw new ResourceNotFoundException("La entrega no tiene foto");
        }
        return new ProofImage(p.getPhoto(), p.getPhotoContentType() == null ? "image/jpeg" : p.getPhotoContentType());
    }

    @Transactional(readOnly = true)
    public ProofImage getSignature(Long orderId) {
        DeliveryProof p = proofRepository.findByOrderId(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("El pedido no tiene prueba de entrega"));
        if (p.getSignature() == null) {
            throw new ResourceNotFoundException("La entrega no tiene firma");
        }
        return new ProofImage(p.getSignature(), "image/png");
    }

    private static byte[] readImage(MultipartFile file, String label) {
        if (file == null || file.isEmpty()) {
            return null;
        }
        if (file.getSize() > MAX_IMAGE_BYTES) {
            throw new ApiException(HttpStatus.BAD_REQUEST, label + " pesa demasiado (máximo 8 MB)");
        }
        if (file.getContentType() == null || !IMAGE_TYPES.contains(file.getContentType())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, label + " debe ser una imagen JPG, PNG o WEBP");
        }
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "No se pudo leer " + label.toLowerCase());
        }
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}

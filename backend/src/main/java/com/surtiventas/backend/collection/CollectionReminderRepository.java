package com.surtiventas.backend.collection;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface CollectionReminderRepository extends JpaRepository<CollectionReminder, Long> {

    @Query("select r from CollectionReminder r join fetch r.sentBy where r.customerId = :customerId order by r.createdAt desc")
    List<CollectionReminder> findByCustomer(@Param("customerId") Long customerId);

    /** The latest reminder per customer: [customerId, createdAt]. */
    @Query("select r.customerId, max(r.createdAt) from CollectionReminder r group by r.customerId")
    List<Object[]> lastByCustomer();
}


# BUMB RENTAL — System Architecture

## 1. System Overview

BUMB RENTAL is designed as an integrated web-based rental management system connecting three major business information systems: ERP, SCM, and CRM.

## 2. ERP — Enterprise Resource Planning

ERP manages internal business operations.

Main functions:
- Inventory management.
- Rental transaction records.
- Financial administration.
- Asset condition monitoring.

## 3. SCM — Supply Chain Management

SCM supports the management of resources and asset availability.

Main functions:
- Supplier records.
- Procurement management.
- Asset acquisition.
- Maintenance and repair tracking.

## 4. CRM — Customer Relationship Management

CRM manages customer relationships and rental services.

Main functions:
- Customer data management.
- Rental catalog.
- Booking management.
- Rental history.
- Customer service records.

## 5. Module Integration

The modules are designed to share relevant business information.

Example workflow:

1. A customer submits a rental booking through CRM.
2. ERP checks inventory availability and rental schedules.
3. ERP records the transaction and payment information.
4. Inventory status is updated.
5. If an item requires replacement or maintenance, SCM manages the related process.
6. Customer rental history is updated.

## 6. Expected Benefits

- Centralized business information.
- Improved operational coordination.
- Reduced duplicate data entry.
- Better decision-making through business records.

## 7. Implementation Status

Detailed technical architecture, database relationships, and API integration will be updated according to the actual application implementation.

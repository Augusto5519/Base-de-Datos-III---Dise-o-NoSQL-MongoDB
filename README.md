# Sistema de Gestión de Almacén y Control de Stock (StockFlow NoSQL)
**Materia:** Base de Datos III  
**Carrera:** Analista en Sistemas / Licenciatura en Sistemas de Información  
**Entregable:** Fase 1 - Definición de Dominio, Modelado Conceptual y Arquitectura NoSQL  


## 1. Definición del Dominio del Problema

### Contexto del Negocio
En el funcionamiento diario de un almacén o comercio minorista/mayorista, la agilidad en la facturación en punto de venta (POS), la trazabilidad del inventario y la inmutabilidad histórica de las transacciones son aspectos críticos. 

Los esquemas relacionales tradicionales suelen fragmentar la información en múltiples tablas normalizadas (`ventas`, `detalle_ventas`, `productos`, `clientes`, `medios_pago`). Para recuperar un ticket de venta completo o consultar el inventario disponible durante una compra, el motor SQL debe ejecutar múltiples operaciones `JOIN`, incrementando el costo computacional de I/O y latencia de lectura. Asimismo, la posterior actualización de precios o datos de catálogo en un sistema relacional mal diseñado puede alterar inadvertidamente registros históricos de facturación si no se cuenta con tablas accesorias de congelamiento de precios.

### Problemática a Resolver
1. **Latencia en Punto de Venta:** Necesidad de registrar y consultar comprobantes completos de forma atómica en una sola operación de lectura/escritura.
2. **Inmutabilidad y Auditoría de Comprobantes:** Garantizar que aumentos de precios, cambios de razón social o modificaciones en la descripción de un producto no alteren las ventas registradas en el pasado.
3. **Catálogo de Artículos Heterogéneo:** Capacidad de almacenar productos con atributos variables (fechas de vencimiento para perecederos, números de lote, unidades fraccionables por peso o artículos por bulto) sin saturar el esquema con campos nulos.
4. **Escalabilidad y Volumen:** Manejar un flujo continuo de compras de clientes recurrentes sin degradar el rendimiento de la base de datos.

### Rol de la Base de Datos NoSQL (MongoDB)
MongoDB actúa como el motor central de persistencia y análisis documental:
- **Estructuras autocontenidas (Embedding):** Almacena las ventas como documentos íntegros (encabezado + ítems + pagos) para lecturas instantáneas en una sola operación de disco.
- **Consultas optimizadas (Query-Driven Design):** La persistencia se diseña en función directa de cómo la aplicación consulta los datos (búsqueda por código de barras, consulta de stock mínimo, emisión de comprobantes).
- **Indexación multillave y flexibilidad de esquema:** Permite búsquedas ágiles por arrays de etiquetas/tags y propiedades específicas por lote sin rigidez estructural.


## 2. Modelado Conceptual Orientado a Documentos (Esquemas JSON)

El sistema se estructura en cuatro colecciones principales: `productos`, `ventas`, `clientes` y `proveedores`.

### Colección: `productos`
Contiene el catálogo general de inventario, costos, precios, umbrales de stock y atributos específicos según el tipo de producto.

```json
{
  "_id": { "$oid": "66a010f1c3d4e5f6a7b80001" },
  "sku": "ALM-ACE-015",
  "codigo_barras": "7791234567890",
  "nombre": "Aceite de Girasol 1.5L",
  "descripcion": "Aceite vegetal comestible de primera prensada",
  "categoria": "Almacén",
  "subcategoria": "Aceites y Grasas",
  "tags": ["girasol", "comestible", "aceite", "1.5L"],
  "unidad_medida": "UNIDAD",
  "precio_venta": 1850.00,
  "precio_costo": 1320.00,
  "stock": {
    "actual": 145,
    "minimo": 25,
    "ubicacion_estanteria": "Pasillo 3 - Estante B"
  },
  "proveedor_id": { "$oid": "66a010f1c3d4e5f6a7b89999" },
  "atributos_especificos": {
    "lote": "L-2026-08",
    "fecha_vencimiento": { "$date": "2027-04-10T00:00:00Z" }
  },
  "activo": true,
  "fecha_actualizacion": { "$date": "2026-08-15T10:30:00Z" }
}


-- Colección: ventas --
{
  "_id": { "$oid": "66a020f1c3d4e5f6a7b80102" },
  "numero_comprobante": "FC-B-0001-00014520",
  "tipo_comprobante": "FACTURA_B",
  "fecha_emision": { "$date": "2026-08-17T11:20:00Z" },
  "cajero_id": { "$oid": "66a030f1c3d4e5f6a7b80203" },
  "cliente": {
    "cliente_id": { "$oid": "66a040f1c3d4e5f6a7b80304" },
    "nombre_razon_social": "Mariana Gómez",
    "identificacion_fiscal": "27-35890123-4",
    "condicion_iva": "CONSUMIDOR_FINAL"
  },
  "items": [
    {
      "producto_id": { "$oid": "66a010f1c3d4e5f6a7b80001" },
      "sku": "ALM-ACE-015",
      "nombre": "Aceite de Girasol 1.5L",
      "cantidad": 2,
      "precio_unitario": 1850.00,
      "descuento_porcentaje": 0.00,
      "subtotal": 3700.00
    },
    {
      "producto_id": { "$oid": "66a010f1c3d4e5f6a7b80005" },
      "sku": "ALM-ARR-001",
      "nombre": "Arroz Largo Fino 1kg",
      "cantidad": 3,
      "precio_unitario": 950.00,
      "descuento_porcentaje": 5.00,
      "subtotal": 2707.50
    }
  ],
  "totales": {
    "subtotal_bruto": 6550.00,
    "descuento_total": 142.50,
    "recargo": 0.00,
    "total_neto": 6407.50
  },
  "pagos": [
    {
      "metodo": "TRANSFERENCIA",
      "monto": 4000.00,
      "referencia_comprobante": "TRF-9823411"
    },
    {
      "metodo": "EFECTIVO",
      "monto": 2407.50,
      "referencia_comprobante": null
    }
  ],
  "estado": "COMPLETADA"
}


-- Colección: clientes --
{
  "_id": { "$oid": "66a040f1c3d4e5f6a7b80304" },
  "nombre_completo": "Mariana Gómez",
  "tipo_documento": "DNI",
  "documento": "35890123",
  "condicion_iva": "CONSUMIDOR_FINAL",
  "contacto": {
    "email": "mariana.gomez@example.com",
    "telefono": "+54 9 261 4556677"
  },
  "direcciones": [
    {
      "tipo": "ENTREGA",
      "calle": "Av. San Martín",
      "numero": "1420",
      "ciudad": "San Martín",
      "provincia": "Mendoza",
      "codigo_postal": "5570"
    }
  ],
  "cuenta_corriente": {
    "habilitada": true,
    "limite_credito": 50000.00,
    "saldo_actual": 0.00
  },
  "activo": true
}


-- Colección: proveedores --

{
  "_id": { "$oid": "66a010f1c3d4e5f6a7b89999" },
  "razon_social": "Distribuidora Cuyo S.A.",
  "cuit": "30-71234567-9",
  "condicion_iva": "RESPONSABLE_INSCRIPTO",
  "contacto_comercial": {
    "nombre_representante": "Roberto Fernández",
    "email": "ventas@distribuidoracuyo.com.ar",
    "telefono": "+54 9 261 4889900"
  },
  "rubro_principal": "Alimentos y Bebidas",
  "dias_visita": ["MARTES", "VIERNES"],
  "activo": true
}
```


## 3. Fundamentación Arquitectónica NoSQL

### A. Justificación de Datos Embebidos (Embedding)

* **Ítems de Venta en la Colección `ventas` (Patrón Snapshot):**
  * **Rendimiento de Lectura:** El caso de uso más frecuente es emitir, reimprimir o consultar un comprobante. Al estar los ítems embebidos, se recupera toda la factura mediante una única operación `findOne()` sin necesidad de ejecutar uniones de datos (`$lookup`).
  * **Inmutabilidad y Consistencia Histórica:** Si el precio de un producto sube en la colección `productos`, la venta pasada no debe verse alterada. Al embeber `nombre`, `precio_unitario` y `descuento` al momento del cobro, el documento queda sellado fiscalmente.
  * **Control de Tamaño (Límite 16 MB):** La relación entre una venta y sus ítems es finita y acotada (1:Few, típicamente de 1 a 80 productos). El tamaño promedio del documento es de ~2 KB, muy lejos del límite físico de 16 MB de MongoDB.

* **Direcciones y Contactos en `clientes`:**
  * Un cliente posee un número reducido de domicilios o vías de contacto (1:Few). Embeberlos en un array evita dispersar información que siempre se lee en conjunto al consultar la ficha del cliente.

* **Desglose de Medios de Pago en `ventas`:**
  * Se admite cobro mixto (ej. efectivo y transferencia). Al ser un array pequeño (1 a 3 elementos), se incluye directamente dentro del documento transaccional.


### B. Justificación de Datos Referenciados (Referencing)

* **Relación `productos` ➔ `proveedores` (`proveedor_id`):**
  * **Prevención de Inconsistencias:** Un único proveedor abastece cientos de productos. Si se anidaran los datos de contacto del proveedor dentro de cada producto, cambiar un número telefónico obligaría a actualizar masivamente miles de documentos, consumiendo recursos y arriesgando inconsistencias.
  * **Normalización Estratégica:** Se utiliza una referencia mediante `ObjectId` para mantener la entidad de proveedores desacoplada e independiente.

* **Relación `ventas` ➔ `clientes` (`cliente_id`):**
  * **Evitar el Antipatrón Document Growth:** Un cliente recurrente puede acumular miles de compras a lo largo del tiempo. Si se anidaran las ventas dentro del documento del cliente, el array crecería indefinidamente (relación 1:Many no acotada), provocando fragmentación de memoria en la caché de WiredTiger y eventualmente superando el límite de 16 MB.
  * **Modelo de Referencia Directa:** Las ventas referencian al cliente mediante `cliente_id`, conservando además una copia ligera de los datos fiscales para agilizar la emisión.

* **Referencia `producto_id` dentro del ítem de venta:**
  * Se almacena el identificador original para garantizar la trazabilidad analítica de reposición y control de inventario hacia la colección `productos`.

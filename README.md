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


---

# Fase 2: Implementación Física, Sembrado y Consultas MQL

## 1. Justificación de la Flexibilidad de Esquema
Para demostrar la capacidad no relacional de MongoDB y la ventaja de no depender de esquemas tabulares rígidos con campos nulos forzados, se diseñaron variaciones estructurales justificadas directamente por la lógica de negocio de un almacén:

1. **Atributos Bromatológicos Heterogéneos en `productos`:** 
   - Los artículos perecederos lácteos o de fiambrería (`LAC-LECH-001`, `FIA-QSO-TYB`) incorporan el subdocumento `atributos_especificos` con `lote`, `fecha_vencimiento` y `temperatura_conservacion_celsius`. 
   - Los productos secos de almacén o de limpieza omiten estos atributos sin desperdiciar almacenamiento.
2. **Productos Fraccionables al Peso vs. Unitarios:** 
   - El producto `FIA-QSO-TYB` añade la propiedad booleana `venta_al_peso: true` y almacena su stock en valores decimales (`14.5 kg`), a diferencia del resto de artículos que operan bajo unidades discretas enteras.
3. **Diferenciación de Perfiles de Cliente:** 
   - Los clientes particulares o de mostrador registran únicamente datos de contacto y DNI.
   - Los clientes comerciales o mayoristas (`Rotisería La Abuela S.A.S.`, `Cafetería Central`) incorporan identificación tributaria (`cuit`), situación impositiva (`condicion_iva`) y el objeto anidado `cuenta_corriente` para la gestión de líneas de crédito.
4. **Logística Integrada en `ventas`:** 
   - Las ventas realizadas en mostrador contienen únicamente ítems y medios de pago.
   - La transacción `FC-B-0001-00014521` añade el subdocumento anidado `envio_domicilio` con los datos de logística (chofer, dirección de entrega y franja horaria).

---

## 2. Sección de Pruebas de Consultas de Lectura (Read - MQL)

Consulta 1: Filtrado Básico por Coincidencia Exacta
Problema de Negocio: Permite al personal de caja o reposición listar de forma inmediata todos los productos activos que pertenecen al rubro "Almacén".
```javascript
db.productos.find({
  categoria: "Almacén",
  activo: true
}); 
```

Consulta 2: Operadores de Comparación ($gt sobre Importes y Fechas)
Problema de Negocio: Auditoría contable para identificar compras mayoristas o de alto valor (totales superiores a $10.000) concretadas a partir del 18 de agosto de 2026.
```javascript
db.ventas.find({
  "totales.total_neto": { $gt: 10000.00 },
  fecha_emision: { $gt: ISODate("2026-08-18T00:00:00Z") }
});
```

Consulta 3: Notación de Punto (Dot Notation) sobre Objetos Anidados
Problema de Negocio: El área de administración filtra los clientes comerciales que cuentan con una línea de crédito habilitada en su cuenta corriente y figuran inscriptos como Responsables Inscriptos ante el IVA.
```javascript
db.clientes.find({
  "cuenta_corriente.habilitada": true,
  condicion_iva: "RESPONSABLE_INSCRIPTO"
});
```

Consulta 4: Proyección Específica con Exclusión Explícita del _id
Problema de Negocio: Terminales de autoconsulta o verificación de precios en góndola. Para minimizar el consumo de ancho de banda y latencia de red, se solicitan únicamente el SKU, la descripción, el precio y las existencias, excluyendo el _id de la base de datos.
```javascript
db.productos.find(
  { activo: true },
  {
    _id: 0,
    sku: 1,
    nombre: 1,
    precio_venta: 1,
    "stock.actual": 1
  }
);
```

Consulta 5: Filtrado en Arreglos con Operador $elemMatch
Problema de Negocio: Detección de ventas por volumen o bulto cerrado. Se identifican comprobantes que contengan al menos un renglón con 3 o más unidades de un mismo artículo cuyo subtotal supere los $5.000.
```javascript
db.ventas.find({
  items: {
    $elemMatch: {
      cantidad: { $gte: 3 },
      subtotal: { $gt: 5000.00 }
    }
  }
});
```

- Actualizaciones Atómicas y Eliminación Segura (Update & Delete)

Operación 6: Actualización con $set (Modificación y Agregado de Propiedad)
Problema de Negocio: Actualización comercial de precio sobre el aceite de girasol e incorporación de la bandera de control bromatológico requiere_refrigeracion.
```javascript
db.productos.updateOne(
  { sku: "ALM-ACE-015" },
  {
    $set: {
      precio_venta: 2100.00,
      fecha_actualizacion: new Date(),
      requiere_refrigeracion: false
    }
  }
);
```

Operación 7: Decremento Atómico con $inc
Problema de Negocio: Rebaja inmediata y segura de 2 unidades de stock físico tras una venta en mostrador, previniendo condiciones de carrera ante compras simultáneas.
```javascript
db.productos.updateOne(
  { sku: "ALM-ACE-015" },
  {
    $inc: { "stock.actual": -2 }
  }
);
```

Operación 8: Eliminación Segura con Criterio Estricto (deleteOne)
Problema de Negocio: Depuración del catálogo maestro. Se garantiza que un artículo solo pueda ser purgado físicamente si se encuentra dado de baja (activo: false), no registra existencias en el depósito (stock.actual: 0) y coincide su SKU unívoco.
```javascript
db.productos.deleteOne({
  sku: "OBS-GAL-OLD",
  activo: false,
  "stock.actual": 0
});
```



## Fase 3: Infraestructura Base de Datos MongoDB: Replica Set, Transacciones ACID y Seguridad

---

### 1. Diagrama de Arquitectura
El diseño del sistema contempla un clúster de MongoDB en configuración de **Replica Set**, asegurando tolerancia a fallos, redundancia de datos y un mecanismo de arbitraje para elecciones automáticas. La aplicación se conecta mediante una cadena de conexión resiliente que gestiona de manera transparente los cambios de estado en los nodos.

```mermaid
graph TD
    App[Aplicación Cliente / Backend] -->|Conexión| RS{Clúster: Replica Set}
    
    subgraph Alta_Disponibilidad [Alta Disponibilidad - Failover]
        P[(Nodo Primario)]
        S[(Nodo Secundario)]
        A((Nodo Árbitro))
        
        P <-->|Replicación Oplog| S
        P -.-|Latidos / Votos| A
        S -.-|Latidos / Votos| A
    end
    
    RS --> P
```

---

### 2. Bitácora del Failover
Para validar la alta disponibilidad del sistema, se ejecutó una simulación controlada de caída del servidor primario. Al detener el proceso en el **Nodo Primario**, el clúster detectó la desconexión e inició automáticamente el proceso de votación y reconfiguración interna. Como resultado, el **Nodo Secundario** fue promovido a Primario, garantizando que el sistema permaneciera operativo sin pérdida de datos.

**Evidencia de Failover:**

![Elección de nuevo Primario](screenshots/failover1.png)
*El sistema detecta la caída del Nodo 1 e inicia la elección de emergencia.*

![Nodo Secundario asume el control](screenshots/failover2.png)
*El nodo secundario asume exitosamente el rol primario para mantener el servicio activo.*

---

### 3. Código de la Transacción
Se implementó un script utilizando la API de transacciones (`session.startTransaction()`) para simular un proceso de negocio crítico. Se probaron dos escenarios para garantizar la atomicidad (ACID): un escenario de éxito (**Commit**) que guarda los datos de manera permanente, y un escenario de fallo provocado (**Rollback**) que cancela la operación entera si ocurre un error a mitad del proceso, manteniendo la base de datos intacta.

**Evidencia de Transacciones ACID:**

![Transacciones Commit y Rollback](screenshots/transaccion.png)
*Ejecución exitosa del Commit (venta registrada y stock descontado) y del Rollback (transacción abortada).*

---

### 4. Reporte de Securización
Se aplicó el paradigma de *Security by Design*. Se modificó la configuración del servidor local en el archivo `mongod.conf` habilitando la autorización obligatoria (`security.authorization: "enabled"`). 

Aplicando el principio de privilegios mínimos, se crearon los siguientes roles de acceso:
1. Un usuario **administrador** general.
2. Un usuario de aplicación (`appuser`) con privilegios `readWrite` restringidos exclusivamente a la base de datos de producción `donjuan_db`.

**Evidencia de Seguridad:**

![Bloqueo de Seguridad Unauthorized](screenshots/seguridad.png)
*El servidor se encuentra blindado, exigiendo credenciales y rechazando cualquier intento de ejecución de comandos mediante accesos anónimos.*

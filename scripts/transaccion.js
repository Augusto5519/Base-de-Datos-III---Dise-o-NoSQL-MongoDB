// BASE DE DATOS III - PROYECTO DON JUAN (StockFlow NoSQL)
// ARCHIVO: scripts/transaccion.js
// Propósito: Demostración de transacciones ACID multidocumento sobre el Replica Set (labRS).
// Proceso crítico: Registrar una venta y descontar el stock del producto de forma atómica.
// Incluye dos escenarios: Éxito (commitTransaction) y Fallo provocado (abortTransaction).
//
// IMPORTANTE: Ejecutar con los 3 nodos del Replica Set activos y usando el usuario de aplicación (appuser):
//   mongosh "mongodb://appuser:<PASS>@localhost:27021,localhost:27022,localhost:27023/donjuan_db?replicaSet=labRS" -f scripts/transaccion.js

const appDb = db.getSiblingDB("donjuan_db");
const sufijo = Date.now();

// ============================================================================
// ESCENARIO 1: TRANSACCIÓN EXITOSA (COMMIT)
// Se venden 2 unidades de ALM-ACE-015, se descuenta su stock y se registra el comprobante.
// ============================================================================
print("\n============================================================");
print("ESCENARIO 1: TRANSACCIÓN EXITOSA (COMMIT)");
print("============================================================");

const skuExito = "ALM-ACE-015";
const cantExito = 2;
const comprobanteExito = `FC-B-0001-ACID-${sufijo}`;

const prodAntesExito = appDb.productos.findOne({ sku: skuExito }, { _id: 1, sku: 1, nombre: 1, precio_venta: 1, "stock.actual": 1 });
print("--- Estado ANTES del Commit ---");
printjson({
  producto: prodAntesExito,
  venta_existente: appDb.ventas.findOne({ numero_comprobante: comprobanteExito })
});

const session1 = db.getMongo().startSession();
try {
  // Todas las operaciones deben ejecutarse usando session1.getDatabase(), nunca db directo
  const txDb = session1.getDatabase("donjuan_db");
  session1.startTransaction();

  const productoTx = txDb.productos.findOne({ sku: skuExito });
  if (!productoTx || productoTx.stock.actual < cantExito) {
    throw new Error(`Stock insuficiente para ${skuExito}`);
  }

  // 1. Descuento atómico de stock dentro de la transacción
  txDb.productos.updateOne(
    { _id: productoTx._id },
    {
      $inc: { "stock.actual": -cantExito },
      $set: { fecha_actualizacion: new Date() }
    }
  );

  // 2. Registro de la venta siguiendo el esquema snapshot del modelo
  const subtotalExito = productoTx.precio_venta * cantExito;
  txDb.ventas.insertOne({
    numero_comprobante: comprobanteExito,
    tipo_comprobante: "FACTURA_B",
    fecha_emision: new Date(),
    cajero_id: ObjectId("66a030f1c3d4e5f6a7b80201"),
    cliente: {
      cliente_id: ObjectId("66a040f1c3d4e5f6a7b80304"),
      nombre_razon_social: "Mariana Gómez",
      identificacion_fiscal: "27-35890123-4",
      condicion_iva: "CONSUMIDOR_FINAL"
    },
    items: [
      {
        producto_id: productoTx._id,
        sku: productoTx.sku,
        nombre: productoTx.nombre,
        cantidad: cantExito,
        precio_unitario: productoTx.precio_venta,
        descuento_porcentaje: 0.0,
        subtotal: subtotalExito
      }
    ],
    totales: {
      subtotal_bruto: subtotalExito,
      descuento_total: 0.0,
      recargo: 0.0,
      total_neto: subtotalExito
    },
    pagos: [
      { metodo: "EFECTIVO", monto: subtotalExito, referencia_comprobante: null }
    ],
    estado: "COMPLETADA"
  });

  session1.commitTransaction();
  print("\n[OK] TRANSACCIÓN CONFIRMADA (Commit): Venta registrada y stock descontado.");
} catch (err) {
  session1.abortTransaction();
  print(`\n[ERROR] Se abortó inesperadamente el escenario de éxito: ${err.message}`);
} finally {
  session1.endSession();
}

const prodDespuesExito = appDb.productos.findOne({ sku: skuExito }, { _id: 1, sku: 1, nombre: 1, "stock.actual": 1 });
const ventaDespuesExito = appDb.ventas.findOne({ numero_comprobante: comprobanteExito }, { numero_comprobante: 1, "totales.total_neto": 1, estado: 1 });
print("--- Estado DESPUÉS del Commit ---");
printjson({
  producto: prodDespuesExito,
  venta_guardada: ventaDespuesExito
});

// ============================================================================
// ESCENARIO 2: FALLO PROVOCADO (ROLLBACK)
// Se inserta una venta y luego falla la validación de stock disponible (regla de negocio).
// abortTransaction() revierte la inserción previa dejando la base intacta.
// ============================================================================
print("\n============================================================");
print("ESCENARIO 2: FALLO PROVOCADO POR REGLA DE NEGOCIO (ROLLBACK)");
print("============================================================");

const skuFallo = "ALM-ARR-001";
const cantSolicitadaFallo = 500; // Supera el stock disponible (90)
const comprobanteFallo = `FC-B-0001-ROLLBACK-${sufijo}`;

const prodAntesFallo = appDb.productos.findOne({ sku: skuFallo }, { _id: 1, sku: 1, nombre: 1, "stock.actual": 1 });
const ventasAntesFallo = appDb.ventas.countDocuments({});
print("--- Estado ANTES del Rollback ---");
printjson({
  producto: prodAntesFallo,
  total_ventas_en_coleccion: ventasAntesFallo
});

const session2 = db.getMongo().startSession();
try {
  const txDb2 = session2.getDatabase("donjuan_db");
  session2.startTransaction();

  const productoTx2 = txDb2.productos.findOne({ sku: skuFallo });
  const subtotalFallo = productoTx2.precio_venta * cantSolicitadaFallo;

  // Paso 1: Se inserta el comprobante dentro de la transacción
  txDb2.ventas.insertOne({
    numero_comprobante: comprobanteFallo,
    tipo_comprobante: "FACTURA_B",
    fecha_emision: new Date(),
    cajero_id: ObjectId("66a030f1c3d4e5f6a7b80201"),
    cliente: {
      cliente_id: ObjectId("66a040f1c3d4e5f6a7b80304"),
      nombre_razon_social: "Mariana Gómez",
      identificacion_fiscal: "27-35890123-4",
      condicion_iva: "CONSUMIDOR_FINAL"
    },
    items: [
      {
        producto_id: productoTx2._id,
        sku: productoTx2.sku,
        nombre: productoTx2.nombre,
        cantidad: cantSolicitadaFallo,
        precio_unitario: productoTx2.precio_venta,
        descuento_porcentaje: 0.0,
        subtotal: subtotalFallo
      }
    ],
    totales: {
      subtotal_bruto: subtotalFallo,
      descuento_total: 0.0,
      recargo: 0.0,
      total_neto: subtotalFallo
    },
    pagos: [
      { metodo: "EFECTIVO", monto: subtotalFallo, referencia_comprobante: null }
    ],
    estado: "COMPLETADA"
  });

  // Paso 2: Validación de regla de negocio a mitad de la transacción
  if (productoTx2.stock.actual < cantSolicitadaFallo) {
    throw new Error(
      `Regla de negocio violada: stock disponible (${productoTx2.stock.actual}) insuficiente para vender ${cantSolicitadaFallo} unidades de ${skuFallo}.`
    );
  }

  // Nunca llega aquí si no hay stock suficiente
  txDb2.productos.updateOne(
    { _id: productoTx2._id },
    { $inc: { "stock.actual": -cantSolicitadaFallo } }
  );

  session2.commitTransaction();
} catch (err) {
  session2.abortTransaction();
  print(`\n[ROLLBACK] TRANSACCIÓN ABORTADA: ${err.message}`);
} finally {
  session2.endSession();
}

const prodDespuesFallo = appDb.productos.findOne({ sku: skuFallo }, { _id: 1, sku: 1, nombre: 1, "stock.actual": 1 });
const ventasDespuesFallo = appDb.ventas.countDocuments({});
const ventaFantasma = appDb.ventas.findOne({ numero_comprobante: comprobanteFallo });

print("--- Estado DESPUÉS del Rollback (la base queda intacta) ---");
printjson({
  producto: prodDespuesFallo,
  total_ventas_en_coleccion: ventasDespuesFallo,
  comprobante_fallido_guardado: ventaFantasma
});

// BASE DE DATOS III - PROYECTO DON JUAN (StockFlow NoSQL)
// ARCHIVO: scripts/seed.js
// Propósito: Carga inicial (sembrado) de las 4 colecciones desde scripts/data/
// usando rutas relativas y EJSON para conservar ObjectId e ISODate exactamente.
//
// Ejecución desde la raíz del repositorio (con usuario de aplicación appuser):
//   mongosh "mongodb://appuser:<PASS>@localhost:27021,localhost:27022,localhost:27023/donjuan_db?replicaSet=labRS" -f scripts/seed.js

const fs = require("fs");
const path = require("path");

const appDb = db.getSiblingDB("donjuan_db");
const dataDir = path.join(process.cwd(), "scripts", "data");

const colecciones = [
  { nombre: "proveedores", archivo: "seed_proveedores.json" },
  { nombre: "clientes", archivo: "seed_clientes.json" },
  { nombre: "productos", archivo: "seed_productos.json" },
  { nombre: "ventas", archivo: "seed_ventas.json" }
];

print("=== Iniciando sembrado en base de datos 'donjuan_db' ===");

for (const col of colecciones) {
  const rutaArchivo = path.join(dataDir, col.archivo);
  const contenido = fs.readFileSync(rutaArchivo, "utf8");
  const documentos = EJSON.parse(contenido);

  // Limpia e inserta para que el sembrado sea reproducible desde cero
  appDb.getCollection(col.nombre).deleteMany({});
  const resultado = appDb.getCollection(col.nombre).insertMany(documentos);

  print(
    `[OK] ${col.nombre}: ${Object.keys(resultado.insertedIds).length} documentos insertados desde ${col.archivo}`
  );
}

print("=== Sembrado completado correctamente ===");

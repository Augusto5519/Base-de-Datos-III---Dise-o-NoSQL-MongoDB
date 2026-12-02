// BASE DE DATOS III - PROYECTO DON JUAN (StockFlow NoSQL)
// ARCHIVO: scripts/insercion-continua.js
// Propósito: Prueba de alta disponibilidad y failover automático en el Replica Set (labRS).
// Inserta registros continuos en donjuan_db.auditoria cada 2 segundos mientras se detiene el nodo primario.
//
// Ejecución con la cadena completa del Replica Set y usuario de aplicación (appuser):
//   mongosh "mongodb://appuser:<PASS>@localhost:27021,localhost:27022,localhost:27023/donjuan_db?replicaSet=labRS" -f scripts/insercion-continua.js

const appDb = db.getSiblingDB("donjuan_db");
let contador = 1;

print("=== Iniciando prueba de inserción continua contra Replica Set 'labRS' ===");
print("Presione Ctrl+C para detener manualmente antes de finalizar las 100 iteraciones.\n");

while (contador <= 100) {
  try {
    // Registra un evento de auditoría y consulta quién responde como primario en ese instante
    const res = appDb.auditoria.insertOne({
      evento: "Ping Failover",
      n: contador,
      fecha: new Date()
    });
    const hello = appDb.runCommand({ hello: 1 });
    print(`[OK] Dato insertado n=${contador} | _id=${res.insertedId} | Primario actual: ${hello.primary}`);
  } catch (e) {
    // Durante la caída del primario y la ventana de elección, el driver reintenta o reporta el error transitorio
    print(`[FAILOVER] Error de servidor en n=${contador} (Esperando nuevo Primario...): ${e.message}`);
  }

  sleep(2000);
  contador++;
}

print("\n=== Prueba de inserción continua finalizada ===");

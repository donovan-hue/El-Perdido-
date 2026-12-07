# 🚛 RutaPesada — Navegación para carga pesada en México

Aplicación web tipo **Google Maps especializada en unidades de carga pesada**, con cobertura
**nacional (toda la República Mexicana)**: traza rutas legales según perfil vehicular y horario,
marca calles **prohibidas** y de **restricción horaria**, y prefiere **libramientos y anillos
viales** para evitar travesías de ciudad.

**Producción:** https://rutapesada.vercel.app

## Funcionalidades

- **Búsqueda de domicilios** en toda la República (gacetero de ~85 ciudades + Nominatim/OpenStreetMap)
  y fijado de puntos sobre el mapa y por GPS.
- **Ruteo dependiente de horario** con perfil vehicular: tortón C2/C3, tractocamión sencillo,
  tracto + semirremolque, doble semirremolque; interruptor de **carga exenta**.
- **Modo "Evitar ciudades"**: penaliza el trazo urbano y prefiere libramientos, circunvalaciones
  y anillos viales (marcados en **morado** en el mapa). Si una alternativa por libramientos
  conviene, se sugiere con un clic.
- **Código de color**: verde = permitido · morado = libramiento · ámbar = restringido por
  horario/permiso · rojo = prohibido · azul = tu ruta.
- **Popups con fundamento legal** por vialidad y **avisos de veda** (p. ej. "sal después de
  las 9:00" con la ruta alternativa punteada).
- **Indicaciones vuelta por vuelta** con nombres reales y última milla para puntos fuera de la
  red de carreteras.

## Reglas de circulación implementadas (ZMG)

| Regla | Horario | Fundamento |
|---|---|---|
| Veda metropolitana AMG | 6:00–9:00 lun–dom | Ley de Movilidad Jalisco / Plan AMG (2020) |
| Operativo López Mateos Sur | 6:00–9:00 | Semov / Policía Vial (2023) |
| Centros históricos (GDL, Zapopan, Tlaquepaque, Tonalá, Tlajomulco) | 24/7 | Bandos municipales |
| Calle Hidalgo (Centro GDL) | 24/7 | Bando de Guadalajara |
| Túnel de la Minerva | informativo | Señalización vial |

Sanciones: 20–30 UMA ($2,074–$3,112 aprox.). El motor de reglas es extensible por ciudad
(`js/data.js`); el resto del país tiene navegación completa y las restricciones locales se van
integrando.

## Arquitectura

```
build.js              → descarga Overpass nacional y genera public/
js/data.js            → reglas de circulación + gacetero
js/router.js          → Dijkstra dependiente de tiempo + formato compacto v2
js/app.js             → interfaz Leaflet
tools/test_route.js   → pruebas automatizadas (node tools/test_route.js)
```

- **Red vial**: Overpass (OpenStreetMap) — 7 regiones nacionales subdivididas en 35 tiles con
  autopistas, autovías y carreteras primarias + 7 zonas metropolitanas con vialidad urbana
  (ZMG, CDMX, Monterrey, Puebla, Tijuana, León, Juárez). Si Overpass satura un tile, se
  **subdivide automáticamente en cuadrantes** (hasta 4×4) y se reintenta. Los **libramientos**
  se detectan por nombre/referencia (`LIBRAMIENTO`, `LIB`, `BYPASS`, `CIRCUNVALACIÓN`, `ANILLO`).
- **Formato compacto v2** (`data/network.json`): nodos codificados como polyline de precisión 5,
  aristas `[a,b,n,c,d,m]` (+ bandera: `1` = libramiento, `2` = autopista de cuota).
  `js/router.js` lo expande en memoria.
- **Build**: `node build.js` (opcional `--quick`, `FORCE_REBUILD=1` ignora la caché de red).
  Si Overpass falla, se genera una red *lite* de respaldo y la app avisa "modo demo".

## Desarrollo local

```bash
node build.js          # genera public/ y data/network.json
node tools/test_route.js
python3 -m http.server 8080   # desde la raíz del proyecto
```

## Limitaciones

- Cartografía de OpenStreetMap: puede diferir puntualmente del señalamiento oficial.
- Sin tráfico en tiempo real ni restricciones de peso por puente (NOM-012-SCT).
- Nominatim y OSM Tiles requieren conexión a internet en el navegador.

Herramienta de apoyo operativo: verifica siempre la señalización y permisos vigentes.

---

## Cumplimiento del Plan Maestro (versión web)

Matriz de los módulos del Plan Maestro de Desarrollo frente a esta implementación (plataforma web):

| Módulo del Plan | Estado | Detalle |
|---|---|---|
| 08 Garaje y configuración vehicular | ✅ | 9 perfiles: camioneta, ligero C2, mediano C3, torton, sencillo, semirremolque, doble remolque, **sobredimensionado** y **MATPEL** (avisos de permiso federal: Ley de Caminos Nacionales / NOM-002-SCT/2011); carga exenta. La ruta para estos perfiles es indicativa y no sustituye la autorización. |
| 09 Interfaz y experiencia | ✅ | Diseño adaptable, modo nocturno, controles grandes, leyenda de colores, simulación de hora de salida. |
| 10 Mapa y búsqueda | ✅ | Direcciones (Nominatim), lugares (gacetero nacional), coordenadas; origen/destino; paradas intermedias; favoritos y recientes locales. |
| 11 Motor de rutas para carga pesada | ✅ | Ruteo nacional A* por tiempos; alternativas por libramientos; modo "Evitar ciudades"; horarios y permisos; explicación de restricciones. Radios de giro/pendientes/peso por eje: fase 2 (datos estructurales). |
| 12 Validación antes de iniciar ruta | ✅ | Checklist por viaje: vehículo, horario, restricciones críticas, datos no verificados y no-garantías. |
| 13 Sistema de restricciones viales | ✅ | Motor georreferenciado con fuente oficial y fecha: ZMG (5 reglas), CDMX Perímetro "A", Monterrey (2), Puebla. |
| 16 Alertas y notificaciones | ✅ | Visuales por severidad con fundamento legal en cada popup. |
| 22 Costos y planificación | ✅ | Distancia, tiempo, combustible editable (precio y rendimiento), comparación de alternativas, exportación GPX, tramos de cuota detectados (⚠ la tarifa de casetas no se estima: consulta CAPUFE/SICT). |
| 23 Historial y gestión de viajes | ✅ | Historial local, guardado con un toque, compartir enlace de ruta. |
| 26 Seguridad operativa y responsabilidad | ✅ | Disclaimers visibles; fuentes y fechas; tramos sin verificar identificados; no sustituye autorización oficial. |
| 03 Cartografía | ✅ | Red vial nacional OpenStreetMap (Overpass, ODbL atribuido); geocodificación Nominatim. |
| 29 Pruebas | ✅ | Humo de reglas (16 casos, tools/smoke_rules.js), regresión de ruteo ZMG, build simulado de 35 tiles, verificación MD5/SHA1 por archivo. |
| 31/36 Despliegue y operación | ✅ | Build reproducible en Vercel, MD5 publicado, caché de tiles, cobertura y limitaciones comunicadas en la app. |
| 15 Navegación GPS en tiempo real | ✅ | Seguimiento en vivo: posición, velocidad, próxima maniobra, distancia/tiempo restante, detección de salida de ruta y recálculo desde tu posición. Notificaciones por voz y segundo plano: fase 2 (requieren app nativa). |
| 20 Modo sin conexión | ✅ | Service worker: app + red vial (ruteo y reglas) en caché tras la primera visita; aviso de datos desactualizados y de límites offline. Descarga de mapas base offline: fase 2. |
| 06/07 Cuentas · 19 comunidad · 21 tráfico en vivo · 24 panel admin · 27 suscripciones · 32 tiendas nativas · tarifas de casetas | ⏳ Fase 2 | Requieren app nativa (Android/iOS), backend con base de datos, fuentes de datos en vivo o tarifas oficiales. Esta versión se mantiene en la arquitectura de 2 servicios (Vercel + OpenStreetMap). |

### Limitaciones publicadas (§37.06)
- Cobertura nacional con subdivisión adaptativa de cuadros pesados; si Overpass no responde ni subdividiendo, los cuadros residuales se listan en la app (`meta.missingTiles` / `partialTiles`) y se reintentan en cada build.
- Reglas de circulación verificadas para ZMG, CDMX (Perímetro "A"), Monterrey y Puebla; el resto del país navega completo sin reglas locales cargadas. Perfiles sobredimensionado/MATPEL: solo aviso de permiso federal (sin restricciones locales inventadas).
- Tiempos y combustible son estimaciones orientativas (sin tráfico en vivo ni tarifas de casetas: los tramos de cuota se marcan, la tarifa se consulta en CAPUFE/SICT).

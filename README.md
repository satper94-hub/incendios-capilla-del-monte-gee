# Severidad del incendio de Capilla del Monte 2024 con dNBR y Random Forest en Google Earth Engine

Trabajo final grupal del taller *Gestión integral de incendios forestales mediante el uso de la plataforma Google Earth Engine* (2024), dictado en el Instituto de Altos Estudios Espaciales Mario Gulich (UNC–CONAE), Córdoba, Argentina, dentro de los cursos de capacitación de la Red Latinoamericana de Teledetección e Incendios Forestales (RedLaTIF). Los resultados del taller se expusieron en la reunión de la RedLaTIF del 3 y 4 de diciembre de 2024. Equipo de Argentina y Perú.

Autores: Gastón Asis, Pedro Pablo Fuentes Montesinos, Federico Ascolani, [Jhonsy Omar Silva López](https://github.com/159jho), Jorge David Giménez y Jean Carlos Perez Vega.

![Severidad del incendio según el dNBR](docs/figuras/mapa_severidad_dnbr.webp)

## Resumen

Entre el 19 de septiembre y el 3 de octubre de 2024 un incendio recorrió las sierras alrededor de Capilla del Monte, en los departamentos Punilla, Ischilín, Totoral, Colón y Cruz del Eje. Con mosaicos Sentinel-2 de antes y después del fuego calculamos el dNBR y su clasificación de severidad, y separamos el área quemada con una clasificación Random Forest de cinco clases. El resultado se comparó con el perímetro publicado por IDECOR y se complementó con focos de calor FIRMS, aerosoles de Sentinel-5P y la serie de NDVI previa al incendio.

## Imágenes pre y post

No se trabajó con una sola imagen ni con un promedio. Para cada período (pre: 1 al 31 de agosto de 2024; post: 15 de septiembre al 9 de octubre de 2024) se toman todas las escenas Sentinel-2 con menos de 20 % de nubes, se enmascaran las nubes con la banda QA60 y se arma un mosaico con `mosaic()`, que en cada píxel se queda con la escena más reciente sin nubes. Sobre esos dos mosaicos se calculan el NBR, el dNBR, los índices y la clasificación.

## Origen del código

El script es una **adaptación** del código del taller *Gestión integral de incendios forestales mediante el uso de la plataforma Google Earth Engine (2024)*. La parte de severidad (máscara de nubes, intervalos del dNBR y cálculo de superficie por clase) sigue la práctica recomendada de UN-SPIDER para mapear severidad de incendios en Earth Engine.

Lo que agregamos para este caso: área de estudio y fechas del incendio, muestras de entrenamiento de cinco clases, índices y pendiente como variables del Random Forest, la app con vista dividida dNBR vs RF y la comparación con IDECOR.

Durante el trabajo hubo varias versiones del script (otras fechas, seis clases, promedio en lugar de mosaico). En el repositorio queda solo la versión final, la que produjo los resultados de la presentación.

## Contenido del repositorio

```
gee/severidad_dnbr_random_forest.js   script de Earth Engine (versión final)
qgis/mapa_severidad.py                composición del mapa de severidad con PyQGIS
data/area_estudio.geojson             rectángulo del área de estudio
data/muestras_entrenamiento.geojson   308 muestras de entrenamiento (label 1 a 5)
resultados/tablas/                    tablas de la presentación en CSV
docs/figuras/                         mapas y diagrama del trabajo
```

## Cómo correr el script

1. Subir los dos GeoJSON de `data/` como assets o dibujarlos en el [Code Editor](https://code.earthengine.google.com/).
2. Crear los imports con estos nombres: `geometry` (área de estudio) y `bosque`, `suelo`, `agua`, `zonas_quemadas`, `asentamientos` (muestras filtradas por `label` 1 a 5). El parámetro `imageVisParam` está escrito al comienzo del script.
3. Ejecutar. La consola muestra la superficie por clase de severidad y la importancia de variables del RF, y el mapa se reemplaza por la vista dividida.

El mapa de severidad del comienzo sale de ese mismo script: se exporta el dNBR (`delta_EDITADO`, en la pestaña Tasks) y se corre `qgis/mapa_severidad.py` con el perímetro de IDECOR:

```
python-qgis-ltr.bat qgis/mapa_severidad.py <carpeta con delta__EDITADO.tif y perimetro.shp> mapa.png
```

El script de QGIS clasifica el dNBR con los mismos umbrales de Earth Engine, lo recorta al perímetro más 1 km y arma la composición.

App publicada: [Visualizador dNBR vs Random Forest](https://ee-pedropablofuentes133.projects.earthengine.app/view/visualizador-dnbr-vs-random-forest).

## Flujo de procesamiento

```mermaid
flowchart TD
    A["Sentinel-2 SR Harmonized<br/>área de estudio, nubosidad < 20 %"] --> B["Pre incendio<br/>01–31 ago 2024"]
    A --> C["Post incendio<br/>15 sep – 09 oct 2024"]
    B --> D["Máscara QA60 y reflectancia 0–1"]
    C --> E["Máscara QA60 y reflectancia 0–1"]
    D --> F["Mosaico pre"]
    E --> G["Mosaico post"]
    F --> H["NBR pre"]
    G --> I["NBR post"]
    H --> J["dNBR = (NBR pre − NBR post) × 1000"]
    I --> J
    G --> K["Índices post<br/>NDVI, NDII, NDWI, EVI"]
    S["SRTM 30 m"] --> L["Pendiente"]
    J --> M["8 clases de severidad<br/>superficie en ha por clase"]
    J --> N["dNBR suavizado 7×7"]
    J --> O["Pila de variables<br/>B2 B3 B4 B8 B11 B12, dNBR,<br/>NDVI, NDWI, EVI, pendiente"]
    K --> O
    L --> O
    P["308 muestras<br/>bosque, suelo, agua,<br/>quemado, urbano"] --> Q
    O --> Q["Random Forest 50 árboles"]
    Q --> R["Mapa de 5 clases<br/>e importancia de variables"]
    N --> T["App: vista dividida dNBR vs RF"]
    R --> T
    R --> U["QGIS: comparación con el<br/>perímetro de IDECOR"]
    M --> V["QGIS: mapas de severidad"]
```

Diagrama del trabajo realizado:

![Diagrama de flujo del trabajo](docs/figuras/02_diagrama_de_flujo.webp)

Fuera de Earth Engine se usaron focos de calor FIRMS (MODIS C6.1 y VIIRS de Suomi-NPP, NOAA-20 y NOAA-21), el índice de aerosoles de Sentinel-5P (Copernicus Browser), la serie de NDVI de febrero a septiembre de 2024 (EOS LandViewer) y capas de IDECOR (límites, red vial e hídrica, localidades, cuarteles de bomberos y cobertura del suelo 2023). Ese procesamiento no está en el repositorio.

## Resultados

Superficie por clase de severidad (dNBR):

| Clase | dNBR | ha |
|---|---|---:|
| Baja severidad | 100 a 269 | 9 218 |
| Moderada-baja | 270 a 439 | 23 472 |
| Moderada-alta | 440 a 659 | 8 519 |
| Alta severidad | ≥ 660 | 112 |
| No quemado | −100 a 99 | 641 |
| Nuevo rebrote (bajo y alto) | < −100 | 11 |

Las cuatro clases quemadas suman unas 41 300 ha; más de la mitad corresponde a severidad moderada-baja.

Comparación del Random Forest con el perímetro de IDECOR (42 046 ha quemadas):

| Indicador | Valor |
|---|---:|
| Coincidencia | 38 958 ha |
| Omisión | 3 088 ha |
| Comisión | 430 ha |
| Fiabilidad del productor | 0,927 |
| Fiabilidad del usuario | 0,989 |

Según la cobertura de IDECOR (2023), lo quemado fue sobre todo matorral o arbustal (38 %) y pastizal natural (37 %), seguido de bosque (15 %) y arbustal con rocas (9 %). Punilla fue el departamento más afectado en 2024, con 21 185 ha. Las tablas completas están en `resultados/tablas/`.

## Mapas

Los mapas se hicieron en QGIS en POSGAR 2007 / Argentina 4. Van en el orden de la presentación: antes, durante y después del incendio.

**Zona de trabajo.** El incendio afectó cinco departamentos del norte de Córdoba: Punilla, Ischilín, Totoral, Colón y Cruz del Eje. El perímetro rodea Capilla del Monte por el sur y el este y llega hasta las cercanías de La Cumbre y Ascochinga.

![Zona de trabajo](docs/figuras/01_zona_de_trabajo.webp)

**Historial de incendios.** El mapa superpone el incendio de 2024 a los incendios de años anteriores (datos de la Dirección de Gestión de Riesgos de IDECOR). Gran parte de la zona ya se había quemado antes, lo que muestra que el fuego es recurrente en estas sierras. La imagen es un cuadro de la animación de la presentación, el del año 2009.

![Historial de incendios](docs/figuras/03_historial_incendios.webp)

**NDVI antes del incendio.** NDVI del 16 y 17 de febrero de 2024, con el perímetro del incendio. En pleno verano la vegetación estaba activa en casi toda el área; la serie temporal de LandViewer muestra que el NDVI medio bajó de cerca de 0,6 a fines de marzo a valores cercanos a 0,35 en los meses secos. El incendio llegó con la vegetación seca del final del invierno.

![NDVI previo al incendio](docs/figuras/05_ndvi_prefuego.webp)

**Focos de calor.** Focos de MODIS y VIIRS (FIRMS) del 20 de septiembre de 2024. Se concentran en el sector central del perímetro, entre Capilla del Monte y Los Cocos. Siguiendo los focos día a día se puede ver hacia dónde avanzó el fuego.

![Focos de calor](docs/figuras/06_focos_de_calor.webp)

**Aerosoles.** A la izquierda, el índice de aerosoles de Sentinel-5P del 22 de septiembre de 2024; a la derecha, la imagen de reflectancia corregida de VIIRS del mismo día. Los valores más altos del índice coinciden con la columna de humo que se ve en VIIRS, que se desplaza hacia el este.

![Aerosoles Sentinel-5P](docs/figuras/07_aerosoles_sentinel5p.webp)

**Imagen Sentinel-2 en falso color.** Combinación SWIR (B12, B8A, B4) del 18 de septiembre de 2024, el día antes del inicio del incendio. Es la referencia de cómo estaba el área; en esta combinación la vegetación se ve verde y lo quemado en tonos oscuros, así que sirve para comparar con las imágenes posteriores.

![Imagen pre y post incendio](docs/figuras/08_imagen_pre_post.webp)

**Severidad dNBR.** Clases de severidad entre el mosaico de agosto y el de septiembre-octubre de 2024. Predomina la severidad moderada-baja (23 472 ha), seguida de la baja (9 218 ha) y la moderada-alta (8 519 ha). La severidad alta ocupa poco (112 ha) y aparece en manchas dentro de los sectores moderados. El mapa del comienzo es la versión nueva de este; en el borde del perímetro se ve la franja de 1 km que se dejó como área de influencia.

![Severidad dNBR](docs/figuras/09_severidad_dnbr.webp)

**Clasificación Random Forest.** Cinco clases: bosque, suelo/cultivo/pastizal, agua, zona quemada y asentamiento. La clasificación se hizo sobre el mosaico post incendio; la zona quemada ocupa casi todo el perímetro de IDECOR.

![Random Forest](docs/figuras/10_random_forest.webp)

**Validación con IDECOR.** Compara la zona quemada del Random Forest con el perímetro oficial. En rosa, la coincidencia (38 958 ha); en azul, lo que IDECOR marca como quemado y el RF no (omisión, 3 088 ha); en amarillo, lo que el RF marca como quemado fuera del perímetro (comisión, 430 ha). La omisión es mayor que la comisión: el RF tiende a dejar afuera algo de área quemada antes que a sumar área de más.

![Validación con IDECOR](docs/figuras/11_validacion_idecor.webp)

**Cobertura afectada.** Cruce del perímetro con la cobertura del suelo de IDECOR (2023). Se quemó sobre todo matorral o arbustal (38 %) y pastizal natural (37 %); el bosque representa el 15 %. El pastizal domina en el sector este y el matorral en el oeste.

![Cobertura afectada](docs/figuras/04_cobertura_afectada.webp)

## Limitaciones

- Los mosaicos se arman con `mosaic()`, que toma el píxel más reciente sin nubes; una mediana del período sería menos sensible a una escena puntual.
- El RF se entrenó con todas las muestras, sin separar un conjunto de validación; la única evaluación es contra el perímetro de IDECOR y solo para quemado y no quemado.
- El NDII y la altitud SRTM se calculan pero no entran al RF.
- La resolución temporal de Sentinel-2 y la nubosidad limitan qué fechas se pueden usar justo después del fuego.

## Conclusiones

La región del Valle de Punilla es muy vulnerable a los incendios forestales. El dNBR y la clasificación Random Forest permitieron delimitar y cuantificar el área afectada, y los resultados coinciden en gran medida con los publicados por la autoridad de aplicación (fiabilidad del productor 0,927 y del usuario 0,989). Los focos de calor de FIRMS mostraron la evolución y propagación del incendio, y combinar fuentes como las emisiones, la cobertura afectada y la serie temporal de NDVI enriquece el análisis.

Las herramientas son de acceso libre, cubren áreas grandes con bajo costo de cómputo y permiten armar apps para los organismos responsables. Como siguientes pasos quedan mejorar la máscara de nubes, validar el RF con muestras independientes y llevar los mapas a talleres con actores locales para la prevención y la respuesta temprana.

**Declaration of generative AI use.** The authors used Claude (Anthropic) only to organize this repository and write its documentation (README, results tables and the short comments in the code), to redraw the flowchart from the original one, and to write the PyQGIS script that lays out the severity map from the authors' dNBR classes and the IDECOR fire perimeter. The Google Earth Engine script is the authors' adaptation of the code from the workshop "Gestión integral de incendios forestales mediante el uso de la plataforma Google Earth Engine (2024)". The study design, training samples, processing, analysis, results, and conclusions were developed and validated by the authors.

## Referencias

- Hunt, E., Wang, L., Qu, J. y Hao, X. (2012). Remote sensing of fuel moisture content from canopy water indices and normalized dry matter index. *Journal of Applied Remote Sensing*, 6(1). https://doi.org/10.1117/1.JRS.6.061705
- Keeley, J. E. (2009). Fire intensity, fire severity and burn severity: a brief review and suggested usage. *International Journal of Wildland Fire*, 18(1), 116–126. https://doi.org/10.1071/WF07049
- Liu, H. y Huete, A. (1995). A feedback based modification of the NDVI to minimize canopy background and atmospheric noise. *IEEE Transactions on Geoscience and Remote Sensing*, 33(2), 457–465. https://doi.org/10.1109/TGRS.1995.8746027
- McFeeters, S. K. (1996). The use of the Normalized Difference Water Index (NDWI) in the delineation of open water features. *International Journal of Remote Sensing*, 17(7), 1425–1432. https://doi.org/10.1080/01431169608948714
- Rouse, J., Haas, R., Schell, J. y Deering, D. (1973). Monitoring vegetation systems in the Great Plains with ERTS. *Third ERTS-1 Symposium*, NASA. https://ntrs.nasa.gov/citations/19740022614
- UN-SPIDER. Recommended Practice: Burn Severity Mapping in Google Earth Engine. https://www.un-spider.org/advisory-support/recommended-practices/recommended-practice-burn-severity

## Cita

Asis, G., Fuentes Montesinos, P. P., Ascolani, F., Silva López, J. O., Giménez, J. D. y Perez Vega, J. C. (2024). *Análisis espacial de incendios forestales del año 2024 mediante Google Earth Engine en la zona de Capilla del Monte, Córdoba, Argentina* [trabajo final del taller]. Instituto Gulich (UNC–CONAE). Presentado en la reunión de la RedLaTIF, Medellín, Colombia.

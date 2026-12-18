/*
Adaptación del código del Taller "Gestión integral de incendios forestales mediante el uso
de la plataforma Google Earth Engine | 2024". La severidad (dNBR) sigue la práctica
recomendada de UN-SPIDER para mapear severidad de incendios en GEE.

Imports necesarios en el Code Editor (ver data/):
  geometry        área de estudio (data/area_estudio.geojson)
  bosque, suelo, agua, zonas_quemadas, asentamientos
                  muestras con propiedad "label" 1 a 5 (data/muestras_entrenamiento.geojson)
  imageVisParam   {bands: ['B11','B8','B4'], min: 0.0499, max: 0.3519, gamma: 1.5}
*/

// Incendio de Capilla del Monte, Córdoba (19/09 al 03/10/2024)

// ---------- Fechas ----------

// pre incendio
var prefire_start = '2024-08-01';
var prefire_end = '2024-08-31';

// post incendio
var postfire_start = '2024-09-15';
var postfire_end = '2024-10-09';


// ---------- Colección ----------

var area = ee.FeatureCollection(geometry);
Map.centerObject(area);

var ImCol = ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
                  .filterBounds(area)
                  .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE',20))

print(ImCol)

var imagery = ee.ImageCollection(ImCol);

var prefireImCol = ee.ImageCollection(imagery
    .filterDate(prefire_start, prefire_end))

 var postfireImCol = ee.ImageCollection(imagery
    .filterDate(postfire_start, postfire_end))

print("Colección de imágenes pre-incendio: ", prefireImCol);
print("Colección de imágenes post-incendio: ", postfireImCol);


// ---------- Máscara de nubes ----------

// bits 10 y 11 de QA60: nubes y cirros
function maskS2sr(image) {
  var cloudBitMask = ee.Number(2).pow(10).int();
  var cirrusBitMask = ee.Number(2).pow(11).int();
  var qa = image.select('QA60');
  var mask = qa.bitwiseAnd(cloudBitMask).eq(0)
      .and(qa.bitwiseAnd(cirrusBitMask).eq(0));
  // reflectancia 0-1
  return image.updateMask(mask).divide(10000)
      .copyProperties(image, ["system:time_start"]);
}

var prefire_CM_ImCol = prefireImCol.map(maskS2sr)
var postfire_CM_ImCol = postfireImCol.map(maskS2sr)


// ---------- Mosaicos ----------

var pre_cm_mos = prefire_CM_ImCol.mosaic().clip(area)
var post_cm_mos = postfire_CM_ImCol.mosaic().clip(area)

print("Imagen en color verdadero previa al incendio: ", pre_cm_mos);
print("Imagen en color verdadero posterior al incendio: ", post_cm_mos);
print("=====================GENERANDO LOS INDICES A USAR========================")


// ---------- Relieve ----------

var srtm = ee.Image('USGS/SRTMGL1_003').clip(area).rename("SRTM");
var slope = ee.Terrain.slope(srtm).rename("SLOPE");
Map.addLayer(slope,[], "Slope_recortado", 0)


// ---------- Índices ----------

// NDVI, NDII, NDWI y EVI (G = 2.5, C1 = 6, C2 = 7.5)
function AddIndex(image) {
      var ndvi = image.expression('float((B8 - B4)/(B8 + B4))', {
        'B4': image.select('B4'),
        'B8': image.select('B8'), })
  image = image.addBands(ndvi.select([0],['NDVI']));

      var ndii = image.expression('float((B8 - B11)/(B8 + B11))', {
        'B11': image.select('B11'),
        'B8': image.select('B8'),  })
  image = image.addBands(ndii.select([0],['NDII']));

      var ndwi = image.expression('float((B3-B8)/(B3+B8))' ,{
        'B3' : image.select('B3'),
        'B8' : image.select('B8')})
  image = image.addBands(ndwi.select([0],['NDWI']));

      var evi = image.expression('float(2.5 * ((B8 - B4) / (B8 + 6 * B4 - 7.5 * B2 + 1)))',{
        'B4': image.select('B4'),
        'B8': image.select('B8'),
        'B2': image.select('B2')});
  image = image.addBands(evi.select([0],["EVI"]));

  return image;
}

var pre_cm_mos_Band = pre_cm_mos.select("B.*")
var post_cm_mos_Band = post_cm_mos.select("B.*")

var MosaicoIndicesPre = AddIndex(pre_cm_mos_Band);
var MosaicoIndicesPost = AddIndex(post_cm_mos_Band);

print("MosaicoIndicesPost Total Bandas",MosaicoIndicesPost)
print("MosaicoIndicesPost Total Bandas",MosaicoIndicesPost)


// ---------- NBR y dNBR ----------

var preNBR = pre_cm_mos.normalizedDifference(['B8', 'B12']);
var postNBR = post_cm_mos.normalizedDifference(['B8', 'B12']);

var dNBR_unscaled = preNBR.subtract(postNBR);

// escalado x1000
var dNBR = dNBR_unscaled.multiply(1000).rename("dNBR");

print("Índice de Área Quemada previa al fuego:", preNBR);
print("Índice de Área Quemada posterior al incendio:", postNBR);
print("Índice diferencial de área quemada: ", dNBR);


// ---------- Visualización ----------

var grey = ['white', 'black'];

var viz = {
    bands: ['B4', 'B3', 'B2'],
    min: 0.0,
    max: 0.3,
    gamma: 1.0
};

Map.centerObject(area, 12)
Map.addLayer(pre_cm_mos, viz, "image_pre_fuego", 0);
Map.addLayer(post_cm_mos, viz, "image_post_fuego", 1)
Map.addLayer(dNBR, {min: -1000, max: 1000, palette: grey}, 'dNBR en escala de grises', 0);

// falso color SWIR-NIR-rojo
var fireVizParam = {
  bands: ['B11', 'B8', 'B4'],
  min: 0,
  max: 3.0,
  gamma: 1.5
};

Map.addLayer(pre_cm_mos, imageVisParam, "Pre-Incendio Falso Color");
Map.addLayer(post_cm_mos, imageVisParam, "Post-Incendio Falso Color");

print("===============INDICE DE SEVERIDAD DE ÁREAS QUEMADAS=====================")


// ---------- Severidad ----------

// intervalos de severidad (Key y Benson)
var sld_intervals =
  '<RasterSymbolizer>' +
    '<ColorMap type="intervals" extended="false" >' +
      '<ColorMapEntry color="#ffffff" quantity="-500" label="-500"/>' +
      '<ColorMapEntry color="#7a8737" quantity="-250" label="-250" />' +
      '<ColorMapEntry color="#acbe4d" quantity="-100" label="-100" />' +
      '<ColorMapEntry color="#0ae042" quantity="100" label="100" />' +
      '<ColorMapEntry color="#fff70b" quantity="270" label="270" />' +
      '<ColorMapEntry color="#ffaf38" quantity="440" label="440" />' +
      '<ColorMapEntry color="#ff641b" quantity="660" label="660" />' +
      '<ColorMapEntry color="#FF0000" quantity="2000" label="2000" />' +
    '</ColorMap>' +
  '</RasterSymbolizer>';

Map.addLayer(dNBR.sldStyle(sld_intervals), {}, 'dNBR clasificado');

// 8 clases de severidad
var thresholds = ee.Image([-1000, -251, -101, 99, 269, 439, 659, 2000]);
var classified = dNBR.lt(thresholds).reduce('sum').toInt();

// suavizado 7x7 para la app
var boxcar = ee.Kernel.square({radius: 3.0, units: 'pixels', normalize: true});
var smooth = dNBR.convolve(boxcar)
Map.addLayer(smooth.sldStyle(sld_intervals), {}, "dNBR Suavizado")


// ---------- Superficie por clase ----------

var allpix =  classified.updateMask(classified);
var pixstats = allpix.reduceRegion({
  reducer: ee.Reducer.count(),
  geometry: area,
  scale: 10
  });
var allpixels = ee.Number(pixstats.get('sum'));
var arealist = [];

// píxeles, ha y % de una clase
var areacount = function(cnr, name) {
 var singleMask =  classified.updateMask(classified.eq(cnr));
 var stats = singleMask.reduceRegion({
  reducer: ee.Reducer.count(),
  geometry: area,
  scale: 10
  });
var pix =  ee.Number(stats.get('sum'));
var hect = pix.multiply(100).divide(10000);                // píxel de 10 x 10 m
var perc = pix.divide(allpixels).multiply(10000).round().divide(100);
arealist.push({Class: name, Pixels: pix, Hectares: hect, Percentage: perc});
};

var names2 = ['NA', 'Alta Severidad', 'Moderada/alta Severidad',
              'Moderada/baja Severidad', 'Baja Severidad',
              'No quemado', 'Nuevo rebrote, Bajo',
              'Nuevo rebrote, Alto'];

for (var i = 0; i < 8; i++) {
  areacount(i, names2[i]);
  }

print('Área quemada por clase de Severidad', arealist, '--> haga clic en la lista de objetos para ver las clases individuales');


// ---------- Random Forest ----------

print("===================CLASIFICACIÓN POR RF=========================")

// pila post incendio: dNBR, bandas, índices, pendiente y SRTM
var img_a_class = dNBR.addBands(MosaicoIndicesPost).addBands(slope).addBands(srtm)

print("imagen a clasificar", img_a_class)
Map.addLayer(img_a_class, viz, "imagen a clasificar", 0 )

// 1 bosque, 2 suelo, 3 agua, 4 quemado, 5 urbano
var muestras = bosque
               .merge(suelo)
               .merge(agua)
               .merge(zonas_quemadas)
               .merge(asentamientos)

var entrenamiento = img_a_class.sampleRegions(muestras, ["label"], 30 );
var bandas = ["B2", "B3", "B4", "B8","B11", "B12","dNBR", "NDVI", "NDWI","EVI","SLOPE"];

var clasificacion = ee.Classifier.smileRandomForest(50).train(entrenamiento, "label", bandas);
var resultado = img_a_class.classify(clasificacion);

// paletas: https://github.com/gee-community/ee-palettes
var palettes = require('users/gena/packages:palettes');
var paleta = palettes.colorbrewer.RdYlGn[5].reverse();

Map.addLayer(resultado, {min: 1, max: 5, palette: ['1a9641',
                                                   'a6d96a',
                                                   '3750ff',
                                                   'fd782b',
                                                   'd7191c']} , "Random Forest", 1);

// suavizado del RF, pendiente de corregir
//var boxcar2 = ee.Kernel.square({radius: 3.0, units: 'pixels', normalize: true});
//var smooth2 = resultado.convolve(boxcar2)
//Map.addLayer(smooth2, {min: 1, max: 5, palette: paleta}, "Random Forest Suavizado", 1)


// ---------- Importancia de variables ----------

print("=================VARIABLES DE IMPORTANCIA======================")
var dict = clasificacion.explain();
print('Explain:',dict);

var variable_importance = ee.Feature(null, ee.Dictionary(dict).get('importance'));

var chart =
ui.Chart.feature.byProperty(variable_importance)
.setChartType('ColumnChart')
.setOptions({
title: 'RF Variables de Importancia',
legend: {position: 'none'},
hAxis: {title: 'Bandas'},
vAxis: {minValue:0, title: 'Importancia'},
});

print(chart, 'Relative Importance');


// ---------- App: vista dividida dNBR vs RF ----------

var mapa_izq = ui.Map();
var mapa_der = ui.Map();

var img_izq = ui.Map.Layer(smooth.sldStyle(sld_intervals), {}, "dNBR Suavizado");
var img_der = ui.Map.Layer(resultado, {min: 1, max: 5, palette: ['1a9641',
                                                                    'a6d96a',
                                                                    '3750ff',
                                                                    'fd782b',
                                                                    'd7191c']} ,
                                                                    "Random Forest");

var capa_izq = mapa_izq.layers().add(img_izq);
var capa_der = mapa_der.layers().add(img_der);

var mapa_division = ui.SplitPanel({
                    firstPanel  : mapa_izq,
                    secondPanel : mapa_der,
                    orientation : "horizontal",
                    wipe        : true        });

ui.root.clear();
ui.root.add(mapa_division);

var mapa_vincular = ui.Map.Linker([mapa_izq, mapa_der]);

mapa_izq.centerObject(geometry, 12);
mapa_der.centerObject(geometry, 12);

var titulo_izq = ui.Label("Clasificacion con dNBR suavizado");
var titulo_der = ui.Label("Clasificacion con Random Forest");

titulo_izq.style().set("position","bottom-left");
titulo_der.style().set("position","bottom-right");

mapa_izq.add(titulo_izq);
mapa_der.add(titulo_der);

// leyenda dNBR
var legend1 = ui.Panel({
  style: {
    position: 'bottom-left',
    padding: '8px 15px'
  }});

var legendTitle1 = ui.Label({
  value: 'Clases del dNBR',
  style: {fontWeight: 'bold',
    fontSize: '18px',
    margin: '0 0 4px 0',
    padding: '0'
    }});

legend1.add(legendTitle1);

// fila de leyenda: cuadro de color + texto
var makeRow = function(color, name) {
      var colorBox = ui.Label({
        style: {
          backgroundColor: '#' + color,
          padding: '8px',
          margin: '0 0 4px 0'
        }});

      var description = ui.Label({
        value: name,
        style: {margin: '0 0 4px 6px'}
      });

      return ui.Panel({
        widgets: [colorBox, description],
        layout: ui.Panel.Layout.Flow('horizontal')
      })};

var palette1 =['7a8737', 'acbe4d', '0ae042', 'fff70b', 'ffaf38', 'ff641b', 'FF0000'];

var names1 = ['Nuevo rebrote, Alto','Nuevo rebrote, Bajo','No quemado', 'Baja Severidad',
'Moderda-Baja Severidad', 'Moderada-Alta Severidad', 'Alta Severidad'];

for (var i = 0; i < 7; i++) {
  legend1.add(makeRow(palette1[i], names1[i]));
  }

mapa_izq.add(legend1);

// leyenda RF
var legend2 = ui.Panel({
  style: {
    position: 'bottom-right',
    padding: '8px 15px'
  }});

var legendTitle2 = ui.Label({
  value: 'Clases del RF',
  style: {fontWeight: 'bold',
    fontSize: '18px',
    margin: '0 0 4px 0',
    padding: '0'
    }});

legend2.add(legendTitle2);

var palette2 =['1a9641', 'a6d96a', '3750ff', 'fd782b', 'd7191c'];

var names2 = ['Clase 1: Bosque', 'Clase 2: Suelo', 'Clase 3: Agua',
              'Clase 4: Zona Quemada', 'Clase 5: Zona Urbana'];

for (var i = 0; i < 5; i++) {
  legend2.add(makeRow(palette2[i], names2[i]));
  }

mapa_der.add(legend2);

// título en ambos mapas
var titulo_mapa1 = ui.Label({
                  value : "Analisis Espacial del Incendio de Capilla del Monte, Córdoba (Setiembre, 2024)",
                  style : {
                          position  : "top-center",
                          fontWeight: "bold",
                          fontSize  : "20px",
                          color     : "white",
                          backgroundColor : "black"
                  }});

var titulo_mapa2 = ui.Label({
                  value : "Analisis Espacial del Incendio de Capilla del Monte, Córdoba (Setiembre, 2024)",
                  style : {
                          position  : "top-center",
                          fontWeight: "bold",
                          fontSize  : "20px",
                          color     : "white",
                          backgroundColor : "black"
                  }});

mapa_izq.add(titulo_mapa1);
mapa_der.add(titulo_mapa2);


// ---------- Exportación ----------

Export.image.toDrive({
  image: dNBR,
  description: 'delta_EDITADO',
  folder: 'EarthEngineExports',
  fileNamePrefix: 'delta__EDITADO',
  region: area,
  scale: 10,
  maxPixels: 1e13,
  crs: 'EPSG:4326'
});

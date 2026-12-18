# Mapa de severidad dNBR con PyQGIS (QGIS 3.44).
# Uso: python-qgis-ltr.bat mapa_severidad.py <carpeta_datos> <salida.png>
# La carpeta debe tener delta__EDITADO.tif (export del script de GEE) y perimetro.shp (IDECOR).
import os, sys
import numpy as np
from osgeo import gdal, ogr, osr
from qgis.core import *
from qgis.PyQt.QtGui import QColor, QFont
from qgis.PyQt.QtCore import QPointF, QRectF, Qt

D = sys.argv[1]
OUT = sys.argv[2]

app = QgsApplication([], False)
app.initQgis()
proj = QgsProject.instance()
crs = QgsCoordinateReferenceSystem('EPSG:5346')
proj.setCrs(crs)

FONT = 'Segoe UI'
def fmt(size, bold=False, color='#1a1a1a'):
    f = QgsTextFormat()
    q = QFont(FONT); q.setBold(bold)
    f.setFont(q); f.setSize(size); f.setSizeUnit(QgsUnitTypes.RenderPoints)
    f.setColor(QColor(color))
    return f

# clasifica el dNBR con los umbrales del script de GEE y recorta al perímetro + 1 km
gdal.UseExceptions()
def clasificar(src_tif, shp, out_tif, buffer_m=1000):
    r = gdal.Open(src_tif)
    a = r.ReadAsArray().astype('float32')
    clase = np.zeros(a.shape, 'uint8')
    for t in (-1000, -251, -101, 99, 269, 439, 659, 2000):
        clase += (a < t)
    # 7 = rebrote alto ... 1 = severidad alta; se invierte a 0..6
    clase = np.where((clase >= 1) & (clase <= 7), 7 - clase, 15).astype('uint8')
    wgs = osr.SpatialReference(); wgs.ImportFromEPSG(4326)
    wgs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    ds = ogr.Open(shp); lyr = ds.GetLayer()
    sp = lyr.GetSpatialRef(); sp.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    tr = osr.CoordinateTransformation(sp, wgs)
    mem = ogr.GetDriverByName('Memory').CreateDataSource('m')
    ml = mem.CreateLayer('p', wgs, ogr.wkbMultiPolygon)
    for f in lyr:
        g = f.GetGeometryRef().Buffer(buffer_m)
        g.Transform(tr)
        nf = ogr.Feature(ml.GetLayerDefn()); nf.SetGeometry(g); ml.CreateFeature(nf)
    m = gdal.GetDriverByName('MEM').Create('', r.RasterXSize, r.RasterYSize, 1, gdal.GDT_Byte)
    m.SetGeoTransform(r.GetGeoTransform()); m.SetProjection(r.GetProjection())
    gdal.RasterizeLayer(m, [1], ml, burn_values=[1])
    clase[m.ReadAsArray() != 1] = 15
    o = gdal.GetDriverByName('GTiff').Create(out_tif, r.RasterXSize, r.RasterYSize, 1, gdal.GDT_Byte, ['COMPRESS=DEFLATE'])
    o.SetGeoTransform(r.GetGeoTransform()); o.SetProjection(r.GetProjection())
    b = o.GetRasterBand(1); b.WriteArray(clase); b.SetNoDataValue(15)
    o = None

clasificado = os.path.join(D, 'dnbr_clases.tif')
clasificar(os.path.join(D, 'delta__EDITADO.tif'), os.path.join(D, 'perimetro.shp'), clasificado)

# capas
osm = QgsRasterLayer('type=xyz&url=https://tile.openstreetmap.org/{z}/{x}/{y}.png&zmax=19&zmin=0', 'OSM', 'wms')
osm.setOpacity(0.6)

dnbr = QgsRasterLayer(clasificado, 'dNBR')
clases = [
    (0, '#1f78b4', 'Rebrote alto'),
    (1, '#7fc3c0', 'Rebrote bajo'),
    (2, '#b9d38a', 'No quemado'),
    (3, '#fbe94e', 'Severidad baja'),
    (4, '#fdae3d', 'Severidad moderada-baja'),
    (5, '#f0642a', 'Severidad moderada-alta'),
    (6, '#c4141b', 'Severidad alta'),
]
r = QgsPalettedRasterRenderer(dnbr.dataProvider(), 1,
        [QgsPalettedRasterRenderer.Class(v, QColor(c), l) for v, c, l in clases])
dnbr.setRenderer(r)

per = QgsVectorLayer(os.path.join(D, 'perimetro.shp'), 'Perímetro del incendio (IDECOR)', 'ogr')
per.setCrs(QgsCoordinateReferenceSystem('EPSG:22184'))
sym = QgsFillSymbol.createSimple({'color': '0,0,0,0', 'outline_color': '#1a1a1a', 'outline_width': '0.18'})
per.renderer().setSymbol(sym)

osm2 = QgsRasterLayer('type=xyz&url=https://tile.openstreetmap.org/{z}/{x}/{y}.png&zmax=19&zmin=0', 'OSM2', 'wms')
for l in (osm, dnbr, per, osm2):
    assert l.isValid(), l.name()
    proj.addMapLayer(l, False)

# layout A4 horizontal
lay = QgsPrintLayout(proj); lay.initializeDefaults(); lay.setName('severidad')
page = lay.pageCollection().page(0)
page.setPageSize(QgsLayoutSize(297, 210, QgsUnitTypes.LayoutMillimeters))
MM = QgsUnitTypes.LayoutMillimeters

def box(x, y, w, h, width=0.35):
    s = QgsLayoutItemShape(lay); s.setShapeType(QgsLayoutItemShape.Rectangle)
    s.attemptMove(QgsLayoutPoint(x, y, MM)); s.attemptResize(QgsLayoutSize(w, h, MM))
    s.setSymbol(QgsFillSymbol.createSimple({'color': '255,255,255,0', 'outline_color': '#1a1a1a', 'outline_width': str(width)}))
    lay.addLayoutItem(s); return s

def label(text, x, y, w, h, size, bold=False, align=Qt.AlignHCenter, valign=Qt.AlignVCenter, italic=False):
    t = QgsLayoutItemLabel(lay); t.setText(text)
    f = fmt(size, bold)
    if italic:
        q = f.font(); q.setItalic(True); f.setFont(q)
    t.setTextFormat(f); t.setHAlign(align); t.setVAlign(valign)
    t.attemptMove(QgsLayoutPoint(x, y, MM)); t.attemptResize(QgsLayoutSize(w, h, MM))
    lay.addLayoutItem(t); return t

X0, Y0, W, H = 8, 8, 281, 194
box(X0, Y0, W, H, 0.5)
COLX = 214  # inicio columna derecha
box(X0, Y0, COLX - X0, 11)
box(COLX, Y0, X0 + W - COLX, 11)
label('Severidad del incendio de Capilla del Monte, Córdoba (septiembre–octubre de 2024)', X0, Y0, COLX - X0, 11, 12, True)
label('UBICACIÓN RELATIVA', COLX, Y0, X0 + W - COLX, 11, 10, True)

# mapa principal
ext = QgsCoordinateTransform(per.crs(), crs, proj).transformBoundingBox(per.extent()).buffered(1000)
mx, my, mw, mh = 14, 26, 194, 150
mp = QgsLayoutItemMap(lay)
mp.attemptMove(QgsLayoutPoint(mx, my, MM)); mp.attemptResize(QgsLayoutSize(mw, mh, MM))
mp.setCrs(crs); mp.setLayers([per, dnbr, osm])
cx, cy = ext.center().x(), ext.center().y()
scale_w = ext.width() / (mw / 1000.0); scale_h = ext.height() / (mh / 1000.0)
sc = max(scale_w, scale_h) * 1.04
hw, hh = sc * mw / 2000.0, sc * mh / 2000.0
mp.zoomToExtent(QgsRectangle(cx - hw, cy - hh, cx + hw, cy + hh))
mp.setScale(round(sc / 5000.0) * 5000)
mp.setFrameEnabled(True); mp.setFrameStrokeWidth(QgsLayoutMeasurement(0.4, MM))
lay.addLayoutItem(mp)
label('Clases de severidad según el dNBR (Sentinel-2)', mx, 19.5, mw, 6, 9.5, True, Qt.AlignLeft)

g = QgsLayoutItemMapGrid('grilla', mp)
g.setCrs(QgsCoordinateReferenceSystem('EPSG:4326'))
g.setIntervalX(0.1); g.setIntervalY(0.1)
g.setStyle(QgsLayoutItemMapGrid.FrameAnnotationsOnly)
g.setFrameStyle(QgsLayoutItemMapGrid.InteriorTicks)
g.setFrameWidth(2.0)
g.setAnnotationEnabled(True)
g.setAnnotationFormat(QgsLayoutItemMapGrid.CustomFormat)
g.setAnnotationExpression("replace(to_dm(@grid_number, @grid_axis, 0, 'suffix'), 'W', 'O')")
g.setAnnotationTextFormat(fmt(7))
g.setAnnotationPrecision(0)
for side in (QgsLayoutItemMapGrid.Left, QgsLayoutItemMapGrid.Right):
    g.setAnnotationDirection(QgsLayoutItemMapGrid.VerticalDescending, side)
for side in (QgsLayoutItemMapGrid.Top, QgsLayoutItemMapGrid.Right):
    g.setAnnotationDisplay(QgsLayoutItemMapGrid.HideAll, side)
mp.grids().addGrid(g)

# norte
na = QgsLayoutItemPicture(lay)
svg = os.path.join(QgsApplication.svgPaths()[0], 'arrows', 'NorthArrow_04.svg')
if not os.path.exists(svg):
    for p in QgsApplication.svgPaths():
        c = os.path.join(p, 'arrows', 'NorthArrow_02.svg')
        if os.path.exists(c): svg = c; break
na.setPicturePath(svg)
na.attemptMove(QgsLayoutPoint(mx + mw - 17, my + 4, MM)); na.attemptResize(QgsLayoutSize(12, 14, MM))
lay.addLayoutItem(na)

# escala
sb = QgsLayoutItemScaleBar(lay); sb.setLinkedMap(mp)
sb.setStyle('Single Box'); sb.setUnits(QgsUnitTypes.DistanceKilometers)
sb.setUnitsPerSegment(2.0); sb.setNumberOfSegments(3); sb.setNumberOfSegmentsLeft(0)
sb.setUnitLabel('km'); sb.setTextFormat(fmt(8)); sb.setHeight(2.2)
sb.setBackgroundEnabled(True); sb.setBackgroundColor(QColor(255, 255, 255, 210))
sb.attemptMove(QgsLayoutPoint(mx + 4, my + mh - 14, MM))
lay.addLayoutItem(sb)

# columna derecha: insets
def inset(title, ext4326, y, h, layers):
    label(title, COLX, y, X0 + W - COLX, 6, 9, True)
    m = QgsLayoutItemMap(lay)
    m.attemptMove(QgsLayoutPoint(COLX + 4, y + 6.5, MM)); m.attemptResize(QgsLayoutSize(X0 + W - COLX - 8, h, MM))
    m.setCrs(QgsCoordinateReferenceSystem('EPSG:3857'))
    tr = QgsCoordinateTransform(QgsCoordinateReferenceSystem('EPSG:4326'), QgsCoordinateReferenceSystem('EPSG:3857'), proj)
    m.setLayers(layers)
    m.zoomToExtent(tr.transformBoundingBox(ext4326))
    m.setFrameEnabled(True); m.setFrameStrokeWidth(QgsLayoutMeasurement(0.3, MM))
    lay.addLayoutItem(m)
    ov = QgsLayoutItemMapOverview('zona', m); ov.setLinkedMap(mp)
    ov.setFrameSymbol(QgsFillSymbol.createSimple({'color': '#d7191c', 'outline_color': '#8b0000', 'outline_width': '0.4'}))
    m.overviews().addOverview(ov)
    return m

inset('Argentina', QgsRectangle(-75.5, -55.5, -52.5, -21.5), 21, 58, [osm2])
inset('Provincia de Córdoba', QgsRectangle(-66.3, -35.3, -61.4, -29.3), 88, 44, [osm2])

# leyenda
ly = 142
label('REFERENCIAS', COLX + 3, ly, 60, 5, 8.5, True, Qt.AlignLeft)
items = [(c, l) for _, c, l in clases]
for i, (c, l) in enumerate(items):
    yy = ly + 6 + i * 4.6
    s = QgsLayoutItemShape(lay); s.setShapeType(QgsLayoutItemShape.Rectangle)
    s.attemptMove(QgsLayoutPoint(COLX + 4, yy, MM)); s.attemptResize(QgsLayoutSize(6, 3.4, MM))
    s.setSymbol(QgsFillSymbol.createSimple({'color': c, 'outline_color': '#333333', 'outline_width': '0.15'}))
    lay.addLayoutItem(s)
    label(l, COLX + 12, yy - 0.6, 62, 4.6, 7.5, False, Qt.AlignLeft)

# nota al pie
box(X0, Y0 + H - 12, W, 12)
label('Escala 1:%s. SRC: POSGAR 2007 / Argentina 4 (EPSG:5346). dNBR = (NBR pre − NBR post) × 1000; pre 01–31/08/2024, post 15/09–09/10/2024; '
      'umbrales de Key y Benson. Línea negra: perímetro del incendio de IDECOR. '
      'Fuentes: Copernicus Sentinel-2, IDECOR, © colaboradores de OpenStreetMap. Elaboración: Grupo 9, Instituto Gulich.' % f"{int(mp.scale()):,}".replace(',', '.'),
      X0 + 3, Y0 + H - 12, W - 6, 12, 7, False, Qt.AlignLeft)

# perímetro: muestra de línea al lado del título del mapa
s = QgsLayoutItemShape(lay); s.setShapeType(QgsLayoutItemShape.Rectangle)
s.attemptMove(QgsLayoutPoint(mx + mw - 58, 20.6, MM)); s.attemptResize(QgsLayoutSize(6, 3.4, MM))
s.setSymbol(QgsFillSymbol.createSimple({'color': '255,255,255,0', 'outline_color': '#202020', 'outline_width': '0.35'}))
lay.addLayoutItem(s)
label('Perímetro del incendio (IDECOR)', mx + mw - 50, 19.5, 50, 6, 7.5, False, Qt.AlignLeft)

ex = QgsLayoutExporter(lay)
st = QgsLayoutExporter.ImageExportSettings(); st.dpi = 220
res = ex.exportToImage(OUT, st)
print('export', res, 'escala', mp.scale())
app.exitQgis()

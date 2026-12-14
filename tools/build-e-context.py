#!/usr/bin/env python3
"""Generate a local visualization excerpt from OpenStreetMap XML and optional MS CSV.gz.

PYTHONPATH=py python build-e-context.py [--microsoft ms-vn-tile.gz]
Export is illustrative, not a survey or navigation dataset. Only e-context.json
(and optionally this generator) belong in the repo, not the source extracts.
"""
import argparse
import csv
import gzip
import json
import math
import re
from pathlib import Path
import xml.etree.ElementTree as ET

from shapely.geometry import LineString, Polygon, box, shape
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, transform, unary_union
from shapely.validation import make_valid

P = Path(__file__).resolve().parent
GATE_GEO = (106.69888, 10.7898)
ANCHOR_WORLD = (29.298, 9.252)
SOURCE_BBOX = (106.69755, 10.78885, 106.70038, 10.79110)
OSM_EXTRACT = "https://api.openstreetmap.org/api/0.6/map?bbox=" + ",".join(map(str, SOURCE_BBOX))
LIMIT = box(-120, -120, 120, 120)
CAMPUS = box(-22, -21, 25, 24)
X_SCALE = 111319.490793 * math.cos(math.radians(GATE_GEO[1]))
Y_SCALE = 111319.490793

ROAD_WIDTHS = {
    "Nguyễn Văn Thủ": 7.5, "Phan Kế Bính": 7.5, "Đinh Tiên Hoàng": 10.2,
    "Nguyễn Đình Chiểu": 8.6, "Điện Biên Phủ": 12.4,
}

def get_tags(el):
    return {tag.attrib['k']: tag.attrib['v'] for tag in el.findall('tag')}

def coords(el, nodes):
    return [nodes[nd.attrib['ref']] for nd in el.findall('nd') if nd.attrib['ref'] in nodes]

def local_en(lon, lat):
    return ((lon - GATE_GEO[0]) * X_SCALE, (lat - GATE_GEO[1]) * Y_SCALE)

def polygon_parts(geom):
    if geom.geom_type == 'Polygon' and not geom.is_empty:
        yield geom
    elif hasattr(geom, 'geoms'):
        for piece in geom.geoms:
            yield from polygon_parts(piece)

def lines_parts(geom):
    if geom.geom_type == 'LineString' and not geom.is_empty:
        yield geom
    elif hasattr(geom, 'geoms'):
        for piece in geom.geoms:
            yield from lines_parts(piece)

def positive_float(val):
    try:
        value = float(str(val).strip().removesuffix('m').strip())
        return round(value, 2) if math.isfinite(value) and value > 0 else None
    except (TypeError, ValueError):
        return None

def point(x, z):
    return [round(x, 2), round(z, 2)]

def emit(args):
    osm = ET.parse(args.osm).getroot()
    nodes = {n.attrib['id']: (float(n.attrib['lon']), float(n.attrib['lat'])) for n in osm.findall('node')}
    ways = osm.findall('way')
    ref = next(w for w in ways if w.attrib['id'] == '599651247')
    start, end = sorted(local_en(*p) for p in coords(ref, nodes))
    ux, uz = end[0] - start[0], end[1] - start[1]
    l = math.hypot(ux, uz)
    ux, uz = ux/l, uz/l
    step = min(l, max(0, -start[0]*ux - start[1]*uz))
    ae, an = start[0] + step*ux, start[1] + step*uz

    def project(lon, lat, _=None):
        east, north = local_en(lon, lat)
        east, north = east-ae, north-an
        return (ANCHOR_WORLD[0] - east*uz + north*ux, ANCHOR_WORLD[1] + east*ux + north*uz)

    # Store the named public street network; private driveways and pedestrian
    # routing are not part of this visual context and must not be used as routing.
    road_pieces = {}
    for w in ways:
        tags = get_tags(w)
        kind = tags.get('highway')
        name = tags.get('name', '')
        points = coords(w, nodes)
        if not name or kind not in ('primary','secondary','residential','tertiary','service','unclassified') or len(points) < 2:
            continue
        if kind == 'service' and not name.startswith('Hẻm'):
            continue
        width = positive_float(tags.get('width')) or ROAD_WIDTHS.get(name, 3.2 if kind == 'service' else 7.0)
        line = LineString([project(*p) for p in points]).intersection(LIMIT)
        # Round-capped removal prevents a street apron projecting into the modeled yard.
        line = line.difference(CAMPUS.buffer(width/2 + .04, join_style='mitre'))
        road_pieces.setdefault((name, width), []).extend(lines_parts(line))
    roads, road_polys = [], []
    for (name, width), pieces in sorted(road_pieces.items()):
        if not pieces:
            continue
        for line in lines_parts(linemerge(pieces)):
            if line.length < 3:
                continue
            road_polys.append(line.buffer(width/2, cap_style='flat'))
            roads.append(dict(name=name, points=[point(x,z) for x,z in line.coords], width=width))
    road_area = unary_union(road_polys)

    # Existing project walking segments stay dominant; carve only where the
    # land-contour excerpt would visually overlap the authoritative route.
    excluded = CAMPUS
    if args.exclusion:
        excluded = unary_union([CAMPUS, shape(json.loads(args.exclusion.read_text()))])

    geoms, buildings = [], []

    def add(geom, height, source):
        geom = make_valid(geom)
        for poly in polygon_parts(geom):
            if not poly.intersects(LIMIT):
                continue
            # Do not publish partial representations of the modeled campus or
            # buildings close enough to conflict with its entrance/path.
            if excluded.intersection(poly).area > .3:
                continue
            if poly.intersection(road_area).area > 1.5:
                continue
            poly = poly.intersection(LIMIT).simplify(.22, preserve_topology=True)
            for part in polygon_parts(poly):
                if part.area < 13 or part.minimum_clearance < .07:
                    continue
                if any(part.intersection(old).area > 0.45 * min(part.area, old.area) for old in geoms):
                    continue
                ring = [point(x,z) for x,z in orient(part, sign=1.0).exterior.coords[:-1]]
                if len(ring) >= 3 and len(set(map(tuple,ring))) >= 3:
                    geoms.append(part)
                    buildings.append(dict(outline=ring, height=height, source=source))

    for way in ways:
        tags = get_tags(way)
        points = coords(way, nodes)
        if tags.get('building') not in ('no', None) and len(points) >= 4 and points[0] == points[-1]:
            add(Polygon([project(*p) for p in points]), positive_float(tags.get('height')), 'OpenStreetMap')

    if args.microsoft:
        load_microsoft(args.microsoft, project, add)

    source = {"roads":{"name":"OpenStreetMap contributors","license":"ODbL 1.0","url":"https://www.openstreetmap.org/copyright","extract":OSM_EXTRACT},
              "footprints":[{"name":"OpenStreetMap contributors","license":"ODbL 1.0","url":"https://www.openstreetmap.org/copyright"}],
              "projection":{"units":"m","bound":120,"sourceBBoxLonLat":list(SOURCE_BBOX),"streetAxis":"Nguyễn Văn Thủ / OSM way 599651247","anchorLonLat":[GATE_GEO[0]+ae/X_SCALE,GATE_GEO[1]+an/Y_SCALE],"anchorXZ":list(ANCHOR_WORLD),"xAxisEastNorth":[-uz,ux],"zAxisEastNorth":[ux,uz],"note":"Approximate local alignment for visualization only. Existing campus model and route anchors are not derived from this context."},
              "interpretation":"Road widths are inferred where not tagged; heights may be estimated by the source and are null if unavailable."}
    if args.microsoft:
        source["footprints"].append({"name":"Microsoft Global ML Building Footprints","license":"CDLA-Permissive-2.0","url":"https://github.com/microsoft/GlobalMLBuildingFootprints","release":"2026-11-12","tile":"Vietnam / 132230111"})
    args.output.write_text(json.dumps(dict(roads=roads,buildings=buildings,provenance=source),ensure_ascii=False,separators=(',',':'))+'\n')
    print(f'{args.output}: {len(roads)} roads, {len(buildings)} buildings')

def load_microsoft(filepath, project, add):
    west,south,east,north = SOURCE_BBOX
    geo_box = box(west,south,east,north)
    with gzip.open(filepath, 'rt', encoding='utf-8', newline='') as f:
        first = f.readline()
        f.seek(0)
        if first.lstrip().startswith('{'):
            first_pos = re.compile(r'"coordinates"\s*:\s*\[+\s*([-+0-9.eE]+)\s*,\s*([-+0-9.eE]+)')
            def nearby_geojson():
                # The extra ~220m from the first ring point accommodates long
                # buildings spanning the bbox; exact geometry is cropped below.
                for line in f:
                    m = first_pos.search(line)
                    if m and west-.002 <= float(m[1]) <= east+.002 and south-.002 <= float(m[2]) <= north+.002:
                        yield {}, json.loads(line)
            rows = nearby_geojson()
        else:
            header = next(csv.reader([first]))
            bbox_key = {k.lower():k for k in header}
            lon_key = next((bbox_key[k] for k in ('longitude','lon','centroidlon','centerlon') if k in bbox_key), None)
            lat_key = next((bbox_key[k] for k in ('latitude','lat','centroidlat','centerlat') if k in bbox_key), None)
            def csv_geoms():
                for row in csv.DictReader(f):
                    if lon_key and lat_key:
                        lon,lat=float(row[lon_key]),float(row[lat_key])
                        if not (west-.001 <= lon <= east+.001 and south-.001 <= lat <= north+.001):
                            continue
                    data = next((v for v in row.values() if isinstance(v,str) and v.lstrip().startswith('{')), None)
                    if data:
                        yield row,json.loads(data)
            rows = csv_geoms()
        for row,data in rows:
            geom = data.get('geometry', data)
            if geom.get('type') not in ('Polygon','MultiPolygon'):
                continue
            geo = shape(geom)
            gx1,gy1,gx2,gy2 = geo.bounds
            if gx1 > east or gx2 < west or gy1 > north or gy2 < south or not geo.intersects(geo_box):
                continue
            props = data.get('properties') or {}
            raw_height = next((p[k] for p in (props,row) for k in p if k.lower() in ('height','buildingheight','height_m')),None)
            transformer = lambda lon, lat, z=None: (project(lon,lat) if isinstance(lon,(float,int)) else tuple(zip(*(project(x,y) for x,y in zip(lon,lat)))))
            add(transform(transformer,geo),positive_float(raw_height),'Microsoft Global ML Building Footprints')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--osm',type=Path,default=P/'ueh-e-osm.xml')
    parser.add_argument('--microsoft',type=Path)
    parser.add_argument('--exclusion',type=Path,help="Optional GeoJSON geometry in local world x/z, not longitude/latitude")
    parser.add_argument('--output',type=Path,default=P/'e-context.json')
    emit(parser.parse_args())

#!/usr/bin/env python3
"""Generate the intro basemap from a small, pinned OpenFreeMap/OSM vector extract.

Requires Python packages mapbox-vector-tile and shapely. Usage:
  python tools/build-intro-network-map.py --cache /tmp/ueh-network-tiles

Attribution in rendered view: OpenFreeMap, OpenMapTiles, © OpenStreetMap
contributors, ODbL. No basemap requests are needed during intro playback.
"""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import gzip
import json
import math
from pathlib import Path
import subprocess
from mapbox_vector_tile import decode
from shapely import box
from shapely.geometry import shape
from shapely.ops import transform

DATA_DATE = '20261122_124456_pt'
PANELS = {
   # Width and height in SVG design coordinates and WGS 84 geographic extent.
   'city': (12, 380, 217, (106.5665, 10.688, 106.7905, 10.814)),
   'central': (13, 380, 167, (106.676, 10.780, 106.721, 10.7995)),
}
ROOT = Path(__file__).resolve().parents[1]
def mercator_y(lat):
    return (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2

def tiles(z,bounds):
    w,s,e,n=bounds
    f=1<<z
    for x in range(math.floor((w+180)*f/360),math.floor((e+180)*f/360)+1):
        for y in range(math.floor(mercator_y(n)*f),math.floor(mercator_y(s)*f)+1):
            yield z,x,y

def fetch(tile,cache):
    z,x,y=tile
    file=cache/f'{z}-{x}-{y}.pbf'
    if not file.exists():
        url=f'https://tiles.openfreemap.org/planet/{DATA_DATE}/{z}/{x}/{y}.pbf'
        subprocess.run(['curl','-fsSL','--max-time','16','--retry','1',url,'-o',str(file)],check=True)
    pbf=file.read_bytes()
    return tile,decode(gzip.decompress(pbf) if pbf[:2]==b'\x1f\x8b' else pbf,default_options={'y_coord_down':True})

def geometries(geom, kind):
    if geom.geom_type==kind and not geom.is_empty:
        yield geom
    elif hasattr(geom,'geoms'):
        for g in geom.geoms:
            yield from geometries(g,kind)

def point(coords):
    return ' '.join(f'{x:.1f}'.rstrip('0').rstrip('.') for x in coords)

def path_line(coords):
    return 'M'+'L'.join(map(point,coords))

def to_paths(geo, polys):
    if polys:
        return ''.join(path_line(g.exterior.coords[:-1])+'Z'+''.join(path_line(h.coords[:-1])+'Z' for h in g.interiors)
            for g in geometries(geo,'Polygon') if g.area >= 2)
    return ''.join(path_line(g.coords) for g in geometries(geo,'LineString') if g.length>=2)

def panel_layers(spec,name,raw):
    z,width,height,bounds=spec
    west,south,east,north=bounds
    yn=mercator_y(north)
    ys=mercator_y(south)
    viewport=box(0,0,width,height)
    out=defaultdict(list)
    for tile in tiles(z,bounds):
        _,tx,ty=tile
        for layer,data in raw[tile].items():
            if layer not in ('water','waterway','transportation','park','landcover','landuse'):
                continue
            extent=data['extent']
            span=extent*(1<<z)
            def project(x,y,z=None):
                return (((tx*extent+x)*360/span-180-west)*width/(east-west),
                       (((ty*extent+y)/span)-yn)*height/(ys-yn))
            for feature in data['features']:
                p=feature['properties']; c=p.get('class','')
                if layer=='transportation':
                    if c in ('motorway','trunk','primary','secondary'):
                        key='major'
                    elif c in ('tertiary','minor') and name=='central':
                        key='minor'
                    elif c=='tertiary' and name=='city':
                        key='minor'
                    else:
                        continue
                elif layer=='waterway':
                    if c not in ('river','canal'): continue
                    key='canals'
                elif layer=='water':
                    key='water'
                elif layer=='park' or (layer=='landcover' and c in ('grass','wood')) or (layer=='landuse' and c in ('cemetery','recreation_ground')):
                    key='green'
                else: continue
                polys=key in ('water','green')
                geom=shape(feature['geometry'])
                if not geom.is_valid: geom=geom.buffer(0) if polys else geom
                d=to_paths(transform(project,geom).intersection(viewport).simplify(.52 if name=='city' else .36),polys)
                if d: out[key].append(d)
    return {'bounds':bounds,'size':[width,height],'paths':{k:''.join(v) for k,v in out.items()}}

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--cache',type=Path,required=True)
    ap.add_argument('--out',type=Path,default=ROOT/'src/data/intro-atlas.js')
    args=ap.parse_args()
    args.cache.mkdir(parents=True,exist_ok=True)
    required=set(tile for z,w,h,bounds in PANELS.values() for tile in tiles(z,bounds))
    print('Reading',len(required),'vector tiles')
    with ThreadPoolExecutor(max_workers=min(6,len(required))) as pool:
        raw=dict(pool.map(lambda t:fetch(t,args.cache),required))
    output={name:panel_layers(spec,name,raw) for name,spec in PANELS.items()}
    args.out.write_text('// Offline excerpt from OpenFreeMap / OpenMapTiles / © OpenStreetMap contributors, ODbL.\n'
                        '// Generated with tools/build-intro-network-map.py; source vector tiles are not checked in.\n'
                        'export const introAtlas='+json.dumps(output,separators=(',',':'))+';\n')
    print(args.out,args.out.stat().st_size)
if __name__=='__main__':
    main()

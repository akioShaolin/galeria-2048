"""Adaptador local RS-274X/Excellon. Não extrai o ZIP no sistema de arquivos."""
import base64
import hashlib
import io
import json
import math
import re
import stat
import sys
import warnings
import zipfile
from pathlib import PurePosixPath

import trimesh
import numpy as np
import mapbox_earcut
from gerbonara import graphic_primitives as gp
from gerbonara.excellon import ExcellonFile
from gerbonara.rs274x import GerberFile
from gerbonara.utils import MM, approximate_arc
from shapely import Polygon, LineString, Point, unary_union, line_merge
from shapely.geometry.polygon import orient

ROLES = {".gko":"outline", ".gm1":"outline", ".gtl":"copper-top", ".gbl":"copper-bottom",
         ".gts":"mask-top", ".gbs":"mask-bottom", ".gto":"silk-top", ".gbo":"silk-bottom",
         ".drl":"drill", ".xln":"drill", ".gtp":"ignore", ".gbp":"ignore"}
ALLOWED = set(ROLES.values())

def need(value, message):
    if not value:
        raise ValueError(message)

def package(raw, mapping):
    layers, seen = {}, set()
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        infos = archive.infolist()
        need(len(infos)<=64 and sum(i.file_size for i in infos)<=24_000_000, "Pacote grande demais.")
        for info in infos:
            name = info.filename
            p = PurePosixPath(name)
            mode = info.external_attr >> 16
            need(not p.is_absolute() and ".." not in p.parts and "\\" not in name and ":" not in name
                 and not stat.S_ISLNK(mode) and not info.flag_bits & 1, "Entrada de pacote insegura.")
            if info.is_dir():
                continue
            need(info.file_size<=6_000_000 and info.file_size<=max(10000,info.compress_size*250) and name not in seen, "Entrada repetida ou excessiva.")
            seen.add(name)
            fallback = "drill" if p.name.lower().endswith("_drill.txt") else "ignore" if p.name.lower().endswith("_pnp.txt") else None
            role = mapping.get(name,ROLES.get(p.suffix.lower(),fallback))
            need(role in ALLOWED, "Mapeie explicitamente o arquivo: "+name)
            if role=="ignore":
                continue
            need(role=="drill" or role not in layers, "Mais de um arquivo para "+role)
            layers.setdefault(role,[]).append(archive.read(info).decode("utf-8-sig"))
    need(set(mapping)<=seen,"O mapeamento cita um arquivo ausente.")
    need("outline" in layers and ("copper-top" in layers or "copper-bottom" in layers),"Informe contorno e ao menos uma face de cobre.")
    return layers

def line(p):
    if isinstance(p,gp.Line):
        return LineString([(p.x1,p.y1),(p.x2,p.y2)])
    if isinstance(p,gp.Arc):
        return LineString(list(approximate_arc(p.cx,p.cy,p.x1,p.y1,p.x2,p.y2,p.clockwise,max_error=.01)))
    raise ValueError("Contorno não suportado: use segmentos ou arcos fechados.")

def surface(p):
    if isinstance(p,gp.Circle):
        return Point(p.x,p.y).buffer(p.r,quad_segs=24)
    if isinstance(p,(gp.Arc,gp.Line)):
        return line(p).buffer(p.width/2,quad_segs=24)
    shape=Polygon(p.to_arc_poly().approximate_arcs().outline)
    need(shape.is_valid,"Região inválida; nenhuma correção automática foi aplicada.")
    return shape

def primitives(file):
    count=0
    for obj in file.objects:
        for p in obj.to_primitives(unit=MM):
            count+=1
            need(count<=50000,"Camada complexa demais.")
            yield p

def gerber(text):
    # Legacy Fritzing: standard rectangular flash with a rectangular hole.
    # Gerbonara handles three-parameter R but not this four-parameter form.
    # Translate only that exact declaration into two standard macro primitives
    # (dark rectangle, clear rectangle). Parsing, units and transforms stay
    # with Gerbonara; never change the manufacturing file itself.
    num=r"([+]?(?:\d+(?:\.\d*)?|\.\d+))"
    def legacy(match):
        number,*dims=match.groups()
        w,h,a,b=map(float,dims)
        need(0<a<w and 0<b<h,"Abertura retangular vazada inválida.")
        name="STUDIOLEGACYR"+number
        need(name not in text,"Nome de macro em conflito.")
        return ("%AM"+name+"*21,1,"+dims[0]+","+dims[1]+",0,0,0*21,0,"+dims[2]+","+dims[3]+",0,0,0*%\n%ADD"+number+name+"*%")
    return GerberFile.from_string(re.sub(r"%ADD(\d+)R,"+"X".join([num]*4)+r"\*%",legacy,text))

def geometry(layers, fritzing=False):
    outline=gerber(layers["outline"][0])
    paths=[line(p) for p in primitives(outline)]
    merged=line_merge(unary_union(paths))
    board=Polygon()
    for ring in getattr(merged,"geoms",[merged]):
        need(ring.is_ring,"Contorno aberto, cruzado ou ambíguo.")
        board=board.symmetric_difference(Polygon(ring.coords))
    need(not board.is_empty and board.is_valid,"Contorno inválido.")
    holes=[]
    for drill in layers.get("drill",[]):
        with warnings.catch_warnings():
            if fritzing:
                warnings.filterwarnings("ignore",message=r'.*Using implicit number format from bare "INCH" statement.*')
            holes.extend(surface(p) for p in primitives(ExcellonFile.from_string(drill)))
    if holes:
        drills=unary_union(holes)
        need(board.buffer(.01).covers(drills),"Furação fora da placa; confira unidade e origem.")
        board=board.difference(drills)
    result={"outline":board}
    for role,files in layers.items():
        if role in ("outline","drill"):
            continue
        shape=Polygon()
        # Batch successive primitives with the same polarity without changing drawing order.
        batch=[];dark=True
        def composite(shape,batch,dark):
            if not batch:
                return shape
            group=unary_union(batch)
            return shape.union(group) if dark else shape.difference(group)
        for obj in gerber(files[0]).objects:
            positive=obj.polarity_dark
            if positive!=dark:
                shape=composite(shape,batch,dark);batch=[];dark=positive
            # Transparent holes in a flashed aperture do not erase pre-existing copper.
            local=Polygon()
            for p in obj.to_primitives(unit=MM):
                polygon=surface(p)
                local=local.union(polygon) if p.polarity_dark==positive else local.difference(polygon)
            batch.append(local)
            need(len(batch)<=50000,"Camada complexa demais.")
        shape=composite(shape,batch,dark)
        result[role]=board.difference(shape) if role.startswith("mask") else board.intersection(shape)
    return result

def extrude(shape,z,height):
    vertices, faces, offset = [], [], 0
    for poly in getattr(shape,"geoms",[shape]):
        if not isinstance(poly,Polygon) or poly.area<=0:
            continue
        poly=orient(poly,sign=1)
        rings=[np.asarray(r.coords,dtype=np.float64)[:-1,:2] for r in [poly.exterior,*poly.interiors]]
        xy=np.ascontiguousarray(np.vstack(rings))
        end=np.cumsum([len(r) for r in rings],dtype=np.uint32)
        cap=mapbox_earcut.triangulate_float64(xy,end).reshape(-1,3).astype(np.int64)
        n=len(xy)
        vertices.append(np.vstack([np.column_stack([xy,np.full(n,level)]) for level in (z,z+height)])*.001)
        faces.extend([offset+cap[:,::-1],offset+n+cap])
        lo=0
        for hi in end:
            a=np.arange(lo,int(hi));b=np.roll(a,-1)
            faces.extend([offset+np.column_stack([a,b,b+n]),offset+np.column_stack([a,b+n,a+n])])
            lo=int(hi)
        offset+=2*n
        need(offset<=1500000,"Geometria grande demais para a prévia.")
    return trimesh.Trimesh(vertices=np.vstack(vertices),faces=np.vstack(faces),process=False) if vertices else None

def convert(raw, options):
    thickness=float(options.get("thickness",0))
    need(math.isfinite(thickness) and .1<=thickness<=10,"Informe a espessura de apresentação em mm.")
    mapping=options.get("mapping",{})
    need(isinstance(mapping,dict),"Mapeamento inválido.")
    tolerance=float(options.get("simplifyMm",0))
    need(math.isfinite(tolerance) and 0<=tolerance<=.05,"Tolerância de visualização inválida.")
    layers=package(raw,mapping)
    with warnings.catch_warnings():
        # Do not silently accept unknown format statements or inferred units.
        warnings.simplefilter("error")
        warnings.filterwarnings("ignore",message=r".*: Deprecated (?:LN |G90 |G70 |G71 |G54 ).*",category=DeprecationWarning)
        shapes=geometry(layers,options.get("fritzing") is True)
    scene=trimesh.Scene()
    for role,shape in shapes.items():
        if shape.is_empty:
            continue
        if tolerance:
            shape=shape.simplify(tolerance,preserve_topology=True)
        base=role.split("-")[0]
        h={"outline":thickness,"copper":.025,"mask":.012,"silk":.008}[base]
        off={"outline":0,"copper":0,"mask":.026,"silk":.04}[base]
        z=0 if base=="outline" else (thickness+off if role.endswith("top") else -off-h)
        color={"outline":[55,67,48,255],"copper":[197,137,48,255],"mask":[23,102,69,255],"silk":[240,241,234,255]}[base]
        mesh=extrude(shape,z,h)
        if mesh is not None:
            mesh.visual=trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(baseColorFactor=color,metallicFactor=0,roughnessFactor=.85))
            scene.add_geometry(mesh,node_name=role)
    info={"converter":"studio-pcb/1","sha256":hashlib.sha256(raw).hexdigest(),"thicknessMm":thickness,
          "roles":list(layers),"mapping":mapping,"simplifyMm":tolerance,"acceptFritzing24":options.get("fritzing") is True,"coordinates":"XY de fabricação comum; milímetros convertidos para metros",
          "assumptions":"Espessura informada; cores e alturas de cobre, máscara e serigrafia são ilustrativas."}
    scene.metadata.update(info)
    return scene.export(file_type="glb"),info

if __name__=="__main__":
    try:
        request=json.load(sys.stdin);model,info=convert(base64.b64decode(request["data"],validate=True),request["options"])
        need(len(model)<=24_000_000,"Modelo grande demais.")
        print(json.dumps({"data":base64.b64encode(model).decode("ascii"),"provenance":info}))
    except Exception as err:
        print(json.dumps({"error":str(err)[:600] or "Pacote incompatível."}))

"""Generate the original low-poly Campus Link urban shared e-bike GLB and studio preview.

Usage:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python tools/build-campus-bike.py

Outputs:
  assets/models/campus-link-ebike.glb
  assets/previews/ebike.png
"""

from pathlib import Path
import math
import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


ROOT = Path(__file__).resolve().parent.parent
GLB_PATH = ROOT / "assets" / "models" / "campus-link-ebike.glb"
PREVIEW_PATH = ROOT / "assets" / "previews" / "ebike.png"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, rgba, roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.45
        if emission and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def link_obj(obj, collection, parent=None):
    collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def make_mesh_object(name, bm, material, collection, parent=None, smooth=True):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    if material:
        obj.data.materials.append(material)
    return link_obj(obj, collection, parent)


def add_cylinder_segment(bm, p1, p2, r1, r2=None, segs=12, cap_ends=True):
    if r2 is None:
        r2 = r1
    a = Vector(p1)
    b = Vector(p2)
    vec = b - a
    length = vec.length
    if length < 1e-5:
        return
    rot = vec.normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
    mat = Matrix.Translation((a + b) * 0.5) @ rot
    bmesh.ops.create_cone(
        bm,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segs,
        radius1=r1,
        radius2=r2,
        depth=length,
        matrix=mat,
    )


def add_box(bm, center, size, euler_xyz=(0.0, 0.0, 0.0)):
    sx, sy, sz = size
    rot = Euler(euler_xyz, "XYZ").to_matrix().to_4x4()
    scale = Matrix.Diagonal((sx, sy, sz, 1.0))
    mat = Matrix.Translation(Vector(center)) @ rot @ scale
    bmesh.ops.create_cube(bm, size=1.0, matrix=mat)


def add_torus(bm, center, major_r, minor_r, major_segs=28, minor_segs=10, axis="Y"):
    # Create ring in XZ plane around Y axis by default for bicycle wheels
    verts_rings = []
    cx, cy, cz = center
    for i in range(major_segs):
        theta = (2.0 * math.pi * i) / major_segs
        ct = math.cos(theta)
        st = math.sin(theta)
        ring = []
        for j in range(minor_segs):
            phi = (2.0 * math.pi * j) / minor_segs
            cp = math.cos(phi)
            sp = math.sin(phi)
            rad = major_r + minor_r * cp
            if axis == "Y":
                vx = cx + rad * ct
                vy = cy + minor_r * sp
                vz = cz + rad * st
            elif axis == "Z":
                vx = cx + rad * ct
                vy = cy + rad * st
                vz = cz + minor_r * sp
            else:
                vx = cx + minor_r * sp
                vy = cy + rad * ct
                vz = cz + rad * st
            ring.append(bm.verts.new((vx, vy, vz)))
        verts_rings.append(ring)

    for i in range(major_segs):
        ni = (i + 1) % major_segs
        for j in range(minor_segs):
            nj = (j + 1) % minor_segs
            bm.faces.new(
                (
                    verts_rings[i][j],
                    verts_rings[ni][j],
                    verts_rings[ni][nj],
                    verts_rings[i][nj],
                )
            )


def add_arc_fender(bm, center_xz, radius, half_width, thickness, a_start_deg, a_end_deg, segs=16):
    cx, cz = center_xz
    outer_r = radius + thickness * 0.5
    inner_r = radius - thickness * 0.5
    rings = []
    for i in range(segs + 1):
        t = i / segs
        ang = math.radians(a_start_deg + (a_end_deg - a_start_deg) * t)
        ca = math.cos(ang)
        sa = math.sin(ang)
        # 4 profile vertices: top-left, top-right, bottom-right, bottom-left
        v_ol = bm.verts.new((cx + outer_r * ca, +half_width, cz + outer_r * sa))
        v_or = bm.verts.new((cx + outer_r * ca, -half_width, cz + outer_r * sa))
        v_ir = bm.verts.new((cx + inner_r * ca, -half_width * 0.9, cz + inner_r * sa))
        v_il = bm.verts.new((cx + inner_r * ca, +half_width * 0.9, cz + inner_r * sa))
        rings.append((v_ol, v_or, v_ir, v_il))

    for i in range(segs):
        a = rings[i]
        b = rings[i + 1]
        for k in range(4):
            nk = (k + 1) % 4
            bm.faces.new((a[k], a[nk], b[nk], b[k]))
    bm.faces.new((rings[0][3], rings[0][2], rings[0][1], rings[0][0]))
    bm.faces.new((rings[-1][0], rings[-1][1], rings[-1][2], rings[-1][3]))


def build_wheel(name, center, tire_r, tire_tube_r, mats, col, parent):
    # Outer rubber tire
    bm_tire = bmesh.new()
    add_torus(bm_tire, (0.0, 0.0, 0.0), tire_r - tire_tube_r, tire_tube_r, major_segs=30, minor_segs=10, axis="Y")
    tire_obj = make_mesh_object(f"{name}_Tire", bm_tire, mats["tire"], col, parent, smooth=True)
    tire_obj.location = center

    # Metallic rim + hub + spokes
    bm_metal = bmesh.new()
    rim_r = tire_r - tire_tube_r * 1.9
    add_torus(bm_metal, (0.0, 0.0, 0.0), rim_r, 0.015, major_segs=26, minor_segs=8, axis="Y")
    # Hub cylinder
    add_cylinder_segment(bm_metal, (0.0, -0.048, 0.0), (0.0, 0.048, 0.0), 0.036, 0.036, segs=14)
    # 12 radial spokes split slightly left/right flange
    spoke_count = 12
    for s in range(spoke_count):
        ang = (2.0 * math.pi * s) / spoke_count
        flange_y = 0.024 if s % 2 == 0 else -0.024
        p_hub = (0.02 * math.cos(ang), flange_y, 0.02 * math.sin(ang))
        p_rim = ((rim_r - 0.005) * math.cos(ang), 0.0, (rim_r - 0.005) * math.sin(ang))
        add_cylinder_segment(bm_metal, p_hub, p_rim, 0.0038, 0.0038, segs=6, cap_ends=False)
    # Rotor disc on left (+Y)
    add_cylinder_segment(bm_metal, (0.0, 0.038, 0.0), (0.0, 0.043, 0.0), 0.082, 0.082, segs=18)

    metal_obj = make_mesh_object(f"{name}_RimSpokes", bm_metal, mats["alloy"], col, parent, smooth=True)
    metal_obj.location = center


def build_phone_cradle_and_screen(bar_center, mats, col, parent):
    # Clamp mount near stem/center of handlebar, angled cleanly toward rider (-X, +Z)
    cx, cy, cz = bar_center
    screen_center = Vector((cx - 0.015, cy, cz + 0.055))
    tilt_from_horizontal = math.radians(38.0)  # +X,+Z up vector along phone face
    up_dir = Vector((math.cos(tilt_from_horizontal), 0.0, math.sin(tilt_from_horizontal))).normalized()
    right_dir = Vector((0.0, -1.0, 0.0))  # viewer sitting behind (-X) sees -Y on the right
    normal_dir = right_dir.cross(up_dir).normalized()  # points toward (-X, +Z) at rider

    rot_mat = Matrix((right_dir, up_dir, normal_dir)).transposed().to_4x4()

    # Clamp & chassis geometry
    bm_clamp = bmesh.new()
    # Bar clamp collar around bar_center
    add_cylinder_segment(bm_clamp, (cx, -0.022, cz), (cx, 0.022, cz), 0.021, 0.021, segs=12)
    # Short stalk to back of phone cradle
    stalk_top = screen_center - normal_dir * 0.022
    add_cylinder_segment(bm_clamp, (cx, 0.0, cz + 0.012), stalk_top, 0.011, 0.012, segs=10)

    def add_oriented_box(bm, offset_local, size_xyz):
        local_pos = right_dir * offset_local[0] + up_dir * offset_local[1] + normal_dir * offset_local[2]
        m = Matrix.Translation(screen_center + local_pos) @ rot_mat @ Matrix.Diagonal((*size_xyz, 1.0))
        bmesh.ops.create_cube(bm, size=1.0, matrix=m)

    # Cradle backplate + 4 gripping claws around phone body
    add_oriented_box(bm_clamp, (0.0, 0.0, -0.013), (0.088, 0.156, 0.008))
    add_oriented_box(bm_clamp, (-0.045, 0.0, -0.004), (0.012, 0.036, 0.018))
    add_oriented_box(bm_clamp, (+0.045, 0.0, -0.004), (0.012, 0.036, 0.018))
    add_oriented_box(bm_clamp, (0.0, -0.079, -0.004), (0.040, 0.012, 0.018))
    add_oriented_box(bm_clamp, (0.0, +0.079, -0.004), (0.040, 0.012, 0.018))
    make_mesh_object("HandlebarPhoneCradle", bm_clamp, mats["dark"], col, parent, smooth=False)

    # Smartphone body housing (dark anodized chassis)
    bm_phone = bmesh.new()
    add_oriented_box(bm_phone, (0.0, 0.0, -0.005), (0.076, 0.148, 0.010))
    make_mesh_object("PhoneBody", bm_phone, mats["phone_body"], col, parent, smooth=False)

    # Exact flat portrait quad named PhoneScreen sitting slightly proud (+0.0012m) of bezel
    bm_screen = bmesh.new()
    uv_layer = bm_screen.loops.layers.uv.new("UVMap")
    hw = 0.0345  # 69mm screen width
    hh = 0.0685  # 137mm screen height (portrait ~1:2)
    z_off = normal_dir * 0.0014

    p_bl = screen_center - right_dir * hw - up_dir * hh + z_off
    p_br = screen_center + right_dir * hw - up_dir * hh + z_off
    p_tr = screen_center + right_dir * hw + up_dir * hh + z_off
    p_tl = screen_center - right_dir * hw + up_dir * hh + z_off

    v0 = bm_screen.verts.new(p_bl)
    v1 = bm_screen.verts.new(p_br)
    v2 = bm_screen.verts.new(p_tr)
    v3 = bm_screen.verts.new(p_tl)
    face = bm_screen.faces.new((v0, v1, v2, v3))

    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv

    make_mesh_object("PhoneScreen", bm_screen, mats["phone_screen"], col, parent, smooth=False)


def build_bike():
    col = bpy.context.scene.collection
    root = bpy.data.objects.new("CampusLinkEbike", None)
    root.empty_display_type = "PLAIN_AXES"
    link_obj(root, col)

    # Neutral clean shared-mobility palette (zero TIER/UEH decals or text; linear RGB values)
    mats = {
        "frame": make_material("FrameTealSlate", (0.032, 0.135, 0.158, 1.0), roughness=0.40, metallic=0.22),
        "battery": make_material("BatteryPackShell", (0.740, 0.800, 0.795, 1.0), roughness=0.36, metallic=0.06),
        "battery_trim": make_material("BatteryTrim", (0.022, 0.085, 0.100, 1.0), roughness=0.50, metallic=0.14),
        "alloy": make_material("AlloyMetal", (0.580, 0.620, 0.640, 1.0), roughness=0.28, metallic=0.84),
        "dark": make_material("MatteCharcoal", (0.022, 0.027, 0.032, 1.0), roughness=0.62, metallic=0.10),
        "tire": make_material("RubberTire", (0.014, 0.016, 0.019, 1.0), roughness=0.84, metallic=0.0),
        "saddle": make_material("SaddleMat", (0.025, 0.030, 0.036, 1.0), roughness=0.72, metallic=0.02),
        "headlight": make_material(
            "HeadlightLens",
            (0.95, 0.97, 0.94, 1.0),
            roughness=0.15,
            metallic=0.0,
            emission=(0.98, 0.97, 0.90, 1.0),
            emission_strength=1.4,
        ),
        "taillight": make_material(
            "TaillightLens",
            (0.75, 0.07, 0.06, 1.0),
            roughness=0.2,
            metallic=0.0,
            emission=(0.88, 0.08, 0.06, 1.0),
            emission_strength=1.2,
        ),
        "phone_body": make_material("PhoneChassis", (0.018, 0.022, 0.027, 1.0), roughness=0.35, metallic=0.50),
        "phone_screen": make_material(
            "PhoneScreenMat",
            (0.030, 0.150, 0.180, 1.0),
            roughness=0.28,
            metallic=0.02,
            emission=(0.045, 0.210, 0.240, 1.0),
            emission_strength=0.65,
        ),
    }

    # Core bike dimensions (metres, tires touch Z = 0)
    wheel_r = 0.325
    tire_tube = 0.036
    rear_ax = (-0.54, 0.0, wheel_r)
    front_ax = (0.56, 0.0, wheel_r)
    bb = (-0.12, 0.0, 0.285)
    seat_cluster = (-0.23, 0.0, 0.72)
    head_bottom = (0.38, 0.0, 0.69)
    head_top = (0.33, 0.0, 0.90)
    stem_top = (0.30, 0.0, 1.055)

    # 1. Front & rear wheels
    build_wheel("FrontWheel", front_ax, wheel_r, tire_tube, mats, col, root)
    build_wheel("RearWheel", rear_ax, wheel_r, tire_tube, mats, col, root)

    # 2. Step-through main frame + fenders + rear rack stays
    bm_frame = bmesh.new()
    # Chunky downtube spine cradling battery + bottom brace
    add_cylinder_segment(bm_frame, (bb[0] + 0.02, 0.0, bb[2] + 0.02), (head_bottom[0] - 0.01, 0.0, head_bottom[2] + 0.03), 0.044, 0.048, segs=14)
    # Gusset collar at head tube
    add_cylinder_segment(bm_frame, head_bottom, head_top, 0.034, 0.034, segs=14)
    # Low step-through tie bar for rigidity
    add_cylinder_segment(bm_frame, (bb[0] - 0.03, 0.0, 0.43), (0.04, 0.0, 0.46), 0.024, 0.024, segs=10)
    # Seat tube
    add_cylinder_segment(bm_frame, bb, seat_cluster, 0.032, 0.032, segs=14)
    # Bottom bracket housing
    add_cylinder_segment(bm_frame, (bb[0], -0.055, bb[2]), (bb[0], 0.055, bb[2]), 0.036, 0.036, segs=14)
    # Chainstays (left/right)
    for sy in (-1, 1):
        add_cylinder_segment(bm_frame, (bb[0], sy * 0.034, bb[2]), (rear_ax[0], sy * 0.068, rear_ax[2]), 0.018, 0.014, segs=10)
        # Seatstays
        add_cylinder_segment(bm_frame, (seat_cluster[0] - 0.01, sy * 0.026, seat_cluster[2] - 0.06), (rear_ax[0], sy * 0.065, rear_ax[2]), 0.015, 0.013, segs=10)

    # Front & rear curved fenders in frame color
    add_arc_fender(bm_frame, (front_ax[0], front_ax[2]), wheel_r + 0.022, 0.038, 0.010, 62.0, 175.0, segs=16)
    add_arc_fender(bm_frame, (rear_ax[0], rear_ax[2]), wheel_r + 0.022, 0.038, 0.010, 18.0, 168.0, segs=18)

    make_mesh_object("StepThroughFrame", bm_frame, mats["frame"], col, root, smooth=True)

    # 3. Integrated downtube battery pack (removable silhouette on upper side of downtube)
    bm_batt = bmesh.new()
    batt_a = Vector((0.02, 0.0, 0.425))
    batt_b = Vector((0.30, 0.0, 0.685))
    batt_mid = (batt_a + batt_b) * 0.5
    batt_dir = (batt_b - batt_a).normalized()
    batt_len = (batt_b - batt_a).length
    batt_angle = math.atan2(batt_dir.z, batt_dir.x)
    add_box(bm_batt, batt_mid + Vector((-0.015, 0.0, 0.022)), (batt_len, 0.092, 0.074), (0.0, -batt_angle, 0.0))
    make_mesh_object("FrameBatteryPack", bm_batt, mats["battery"], col, root, smooth=False)

    bm_btrim = bmesh.new()
    # Battery top cap + dark latch + subtle charge seam
    add_box(bm_btrim, batt_b + Vector((-0.02, 0.0, 0.026)), (0.045, 0.096, 0.080), (0.0, -batt_angle, 0.0))
    add_box(bm_btrim, batt_a + Vector((0.005, 0.0, 0.018)), (0.035, 0.096, 0.078), (0.0, -batt_angle, 0.0))
    make_mesh_object("BatteryLatchTrim", bm_btrim, mats["battery_trim"], col, root, smooth=False)

    # 4. Alloy fork, stem, seatpost, rear carrier, front basket frame, kickstand & crank arms
    bm_alloy = bmesh.new()
    fork_crown = (0.40, 0.0, 0.66)
    for sy in (-1, 1):
        add_cylinder_segment(bm_alloy, (fork_crown[0], sy * 0.055, fork_crown[2]), (front_ax[0], sy * 0.064, front_ax[2]), 0.020, 0.014, segs=10)
    add_cylinder_segment(bm_alloy, (fork_crown[0], -0.056, fork_crown[2]), (fork_crown[0], 0.056, fork_crown[2]), 0.022, 0.022, segs=10)
    # Steerer / stem + seatpost
    add_cylinder_segment(bm_alloy, head_top, stem_top, 0.019, 0.017, segs=12)
    seat_top = (-0.265, 0.0, 0.855)
    add_cylinder_segment(bm_alloy, seat_cluster, seat_top, 0.017, 0.017, segs=12)

    # Front cargo rack / basket rails (open-top utilitarian style mounted on headtube/fork)
    basket_base = Vector((0.50, 0.0, 0.725))
    add_cylinder_segment(bm_alloy, (head_bottom[0], 0.0, 0.725), (basket_base.x - 0.10, 0.0, 0.725), 0.016, 0.016, segs=8)
    for sy in (-1, 1):
        add_cylinder_segment(bm_alloy, (0.44, sy * 0.06, 0.70), (basket_base.x + 0.06, sy * 0.13, 0.72), 0.008, 0.008, segs=6)
    bx, bz, bw, bl, bh = 0.52, 0.725, 0.145, 0.125, 0.125
    # Bottom & top perimeter rails + corner posts
    for z_rail in (bz, bz + bh):
        pts = [
            (bx - bl, -bw, z_rail),
            (bx + bl, -bw, z_rail),
            (bx + bl, +bw, z_rail),
            (bx - bl, +bw, z_rail),
        ]
        for k in range(4):
            add_cylinder_segment(bm_alloy, pts[k], pts[(k + 1) % 4], 0.009, 0.009, segs=8)
    for px in (bx - bl, bx + bl):
        for py in (-bw, +bw):
            add_cylinder_segment(bm_alloy, (px, py, bz), (px, py, bz + bh), 0.008, 0.008, segs=8)
    for py_slat in (-0.08, -0.025, 0.025, 0.08):
        add_cylinder_segment(bm_alloy, (bx - bl, py_slat, bz), (bx + bl, py_slat, bz), 0.006, 0.006, segs=6)

    # Dual-leg central kickstand resting cleanly on Z = 0
    for sy in (-1, 1):
        add_cylinder_segment(bm_alloy, (bb[0] - 0.06, sy * 0.04, 0.25), (bb[0] - 0.11, sy * 0.12, 0.014), 0.010, 0.009, segs=8)

    make_mesh_object("AlloyComponents", bm_alloy, mats["alloy"], col, root, smooth=True)

    # 5. Dark trim: swept handlebars, grips, brake levers, chain guard, crank/pedals, basket mat
    bm_dark = bmesh.new()
    # Swept riser handlebar curving comfortably back toward rider
    bar_mid = Vector((stem_top[0], 0.0, stem_top[2]))
    bar_points_l = [
        bar_mid,
        Vector((stem_top[0] - 0.01, 0.085, stem_top[2] + 0.012)),
        Vector((stem_top[0] - 0.045, 0.20, stem_top[2] + 0.018)),
        Vector((stem_top[0] - 0.095, 0.305, stem_top[2] + 0.015)),
    ]
    for side in (-1, 1):
        pts = [Vector((p.x, p.y * side, p.z)) for p in bar_points_l]
        for k in range(len(pts) - 1):
            add_cylinder_segment(bm_dark, pts[k], pts[k + 1], 0.014, 0.014, segs=10)
        # Grip sleeve
        add_cylinder_segment(bm_dark, pts[2], pts[3], 0.019, 0.019, segs=12)
        # Brake lever
        add_cylinder_segment(bm_dark, pts[2] + Vector((0.025, -0.02 * side, -0.012)), pts[3] + Vector((0.032, -0.025 * side, -0.016)), 0.006, 0.005, segs=6)

    # Chain guard + crankset + pedals (kept clear of rear stays)
    add_box(bm_dark, ((bb[0] + rear_ax[0]) * 0.5, -0.040, (bb[2] + rear_ax[2]) * 0.5 + 0.004), (0.42, 0.020, 0.082), (0.0, -0.09, 0.0))
    add_cylinder_segment(bm_dark, (bb[0], -0.056, bb[2]), (bb[0], -0.036, bb[2]), 0.078, 0.078, segs=16)
    add_cylinder_segment(bm_dark, (bb[0], 0.068, bb[2]), (bb[0] - 0.04, 0.072, bb[2] - 0.145), 0.012, 0.010, segs=8)
    add_cylinder_segment(bm_dark, (bb[0], -0.076, bb[2]), (bb[0] + 0.04, -0.080, bb[2] + 0.145), 0.012, 0.010, segs=8)
    add_box(bm_dark, (bb[0] - 0.04, 0.115, bb[2] - 0.145), (0.085, 0.068, 0.022))
    add_box(bm_dark, (bb[0] + 0.04, -0.120, bb[2] + 0.145), (0.085, 0.068, 0.022))

    # Headlight barrel mounted neatly on front exterior of basket + basket base tray
    add_cylinder_segment(bm_dark, (bx + bl + 0.008, 0.0, bz + 0.062), (bx + bl + 0.062, 0.0, bz + 0.062), 0.025, 0.023, segs=12)
    add_box(bm_dark, (bx, 0.0, bz + 0.004), (bl * 1.92, bw * 1.92, 0.008))

    make_mesh_object("CharcoalTrim", bm_dark, mats["dark"], col, root, smooth=True)

    # 6. Contoured low-poly comfort saddle (smooth beveled cushion)
    bm_saddle = bmesh.new()
    add_box(bm_saddle, (-0.285, 0.0, 0.878), (0.18, 0.155, 0.052), (0.0, 0.04, 0.0))
    add_box(bm_saddle, (-0.190, 0.0, 0.882), (0.11, 0.064, 0.040), (0.0, -0.05, 0.0))
    bmesh.ops.bevel(bm_saddle, geom=list(bm_saddle.edges), offset=0.014, segments=2, affect="EDGES")
    make_mesh_object("Saddle", bm_saddle, mats["saddle"], col, root, smooth=True)

    # 7. Headlight & taillight lenses
    bm_hl = bmesh.new()
    add_cylinder_segment(bm_hl, (bx + bl + 0.060, 0.0, bz + 0.062), (bx + bl + 0.068, 0.0, bz + 0.062), 0.021, 0.018, segs=12)
    make_mesh_object("Headlight", bm_hl, mats["headlight"], col, root, smooth=True)

    bm_tl = bmesh.new()
    add_box(bm_tl, (rear_ax[0] - wheel_r - 0.024, 0.0, rear_ax[2] + 0.13), (0.020, 0.042, 0.028), (0.0, 0.35, 0.0))
    make_mesh_object("Taillight", bm_tl, mats["taillight"], col, root, smooth=False)

    # 8. Handlebar Phone Clamp + PhoneScreen (parented under CampusLinkEbike)
    build_phone_cradle_and_screen(stem_top, mats, col, root)

    return root


def count_triangles(root):
    total = 0
    for obj in root.children_recursive:
        if obj.type == "MESH":
            for p in obj.data.polygons:
                total += max(1, len(p.vertices) - 2)
    return total


def export_glb(root):
    GLB_PATH.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for child in root.children_recursive:
        child.select_set(True)
    bpy.context.view_layer.objects.active = root

    bpy.ops.export_scene.gltf(
        filepath=str(GLB_PATH),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )


def render_preview():
    PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    col = scene.collection

    # Soft studio ground + backdrop
    bm_floor = bmesh.new()
    bmesh.ops.create_grid(bm_floor, x_segments=1, y_segments=1, size=8.0)
    floor_mat = make_material("StudioFloor", (0.935, 0.958, 0.955, 1.0), roughness=0.92, metallic=0.0)
    floor_obj = make_mesh_object("StudioGround", bm_floor, floor_mat, col, None, smooth=False)
    floor_obj.location = (0.0, 0.0, -0.002)

    # Neutral world light
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.918, 0.949, 0.946, 1.0)
        bg.inputs[1].default_value = 0.85

    # Key, fill, rim area lights
    def add_area_light(name, loc, target, energy, size, color=(1.0, 1.0, 1.0)):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = color
        lobj = bpy.data.objects.new(name, ldata)
        col.objects.link(lobj)
        lobj.location = loc
        direction = Vector(target) - Vector(loc)
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return lobj

    target = (0.05, 0.0, 0.54)
    add_area_light("KeyLight", (-1.8, -2.4, 2.7), target, energy=260.0, size=2.4, color=(1.0, 0.98, 0.95))
    add_area_light("FillLight", (2.5, -2.0, 1.8), target, energy=110.0, size=3.0, color=(0.90, 0.97, 1.0))
    add_area_light("RimLight", (1.6, 2.4, 2.1), target, energy=140.0, size=2.0, color=(1.0, 1.0, 1.0))

    # 3/4 rider-side right camera showing full frame AND clear handlebar phone screen with clean padding
    cam_data = bpy.data.cameras.new("PreviewCamera")
    cam_data.lens = 40.0
    cam_obj = bpy.data.objects.new("PreviewCamera", cam_data)
    col.objects.link(cam_obj)
    cam_loc = Vector((-1.62, -1.96, 1.32))
    cam_target = Vector((0.04, 0.0, 0.56))
    cam_obj.location = cam_loc
    cam_obj.rotation_euler = (cam_target - cam_loc).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    if hasattr(scene.cycles, "use_denoising"):
        scene.cycles.use_denoising = True
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(PREVIEW_PATH)

    bpy.ops.render.render(write_still=True)


def main():
    clear_scene()
    bike_root = build_bike()
    tris = count_triangles(bike_root)
    export_glb(bike_root)
    render_preview()
    glb_bytes = GLB_PATH.stat().st_size if GLB_PATH.exists() else 0
    png_bytes = PREVIEW_PATH.stat().st_size if PREVIEW_PATH.exists() else 0
    print(f"BUILT campus-link-ebike.glb: {glb_bytes} bytes, {tris} triangles")
    print(f"RENDERED ebike.png: {png_bytes} bytes")


if __name__ == "__main__":
    main()

import bpy
import bmesh
import math
import os
import tempfile
import numpy as np
from PIL import Image
from mathutils import Matrix, Vector

OUT_DIR = "/workspace/assets/models"
os.makedirs(OUT_DIR, exist_ok=True)
TEX_TMP_DIR = tempfile.mkdtemp(prefix="soldier_tex_")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def save_proc_texture(name, arr_rgb):
    path = os.path.join(TEX_TMP_DIR, f"{name}.png")
    img = Image.fromarray(np.clip(arr_rgb, 0, 255).astype(np.uint8), mode="RGB")
    img.save(path)
    return path


def make_textures():
    """256x256 GoldSrc / Early-2000s crisp painted-style tactical textures."""
    rng = np.random.default_rng(1337)
    h, w = 256, 256
    yy, xx = np.mgrid[0:h, 0:w]

    # 1. Angreifer olive-drab / khaki combat shirt (painted creases + pocket seams + canvas grain)
    cloth_ang = np.zeros((h, w, 3), dtype=np.float32)
    cloth_ang[:, :] = [114, 118, 82]
    weave_a = ((xx % 4 == 0).astype(np.float32) * 5.0 - (yy % 4 == 0).astype(np.float32) * 4.0)
    folds_a = (
        np.sin(yy * 0.14 + np.sin(xx * 0.06) * 2.2) * 14.0
        + np.cos(xx * 0.09 - yy * 0.07) * 7.0
    )
    seam_v = ((np.abs(xx - 128) < 3) | (np.abs(xx - 64) < 2) | (np.abs(xx - 192) < 2)).astype(np.float32) * -18.0
    seam_h = ((yy % 64) < 3).astype(np.float32) * -12.0
    noise_a = rng.normal(0, 4.5, (h, w))
    for c, tint in enumerate([1.0, 1.0, 0.85]):
        cloth_ang[:, :, c] += (weave_a + folds_a + seam_v + seam_h + noise_a) * tint

    # 2. Angreifer baggy khaki/sand desert BDU cargo pants (warm tan + heavy creases + knee/hem dust)
    pants_ang = np.zeros((h, w, 3), dtype=np.float32)
    pants_ang[:, :] = [160, 140, 100]
    folds_pa = (
        np.sin(yy * 0.16 + np.sin(xx * 0.08) * 1.9) * 16.0
        + np.sin(xx * 0.11 + yy * 0.05) * 8.0
    )
    dust_grad = (1.0 - yy / h) * -18.0
    pocket_lines = (
        (((yy > 90) & (yy < 165)) & ((np.abs(xx - 64) < 2) | (np.abs(xx - 192) < 2))).astype(np.float32) * -22.0
    )
    noise_pa = rng.normal(0, 5.0, (h, w))
    for c in range(3):
        pants_ang[:, :, c] += weave_a * 0.8 + folds_pa + dust_grad + pocket_lines + noise_pa

    # 3. Angreifer dark canvas chest rig & ammo webbing (high-contrast straps, stitching, canvas weave)
    vest_ang = np.zeros((h, w, 3), dtype=np.float32)
    vest_ang[:, :] = [58, 52, 42]
    web_h = ((yy % 28) < 10).astype(np.float32) * 16.0
    web_s = ((yy % 28) == 10).astype(np.float32) * -20.0
    stitch_a = (((xx % 24) < 2) & ((yy % 28) < 10)).astype(np.float32) * -16.0
    canvas_a = (((xx + yy) % 4) == 0).astype(np.float32) * 5.0
    for c in range(3):
        vest_ang[:, :, c] += web_h + web_s + stitch_a + canvas_a + rng.normal(0, 4.0, (h, w))

    # 4. Angreifer crimson-red headband / bandana (vibrant GoldSrc red + crisp cloth weave + fold shadows)
    bandana = np.zeros((h, w, 3), dtype=np.float32)
    bandana[:, :] = [184, 42, 34]
    b_weave = (((xx // 4) + (yy // 4)) % 2 == 0).astype(np.float32) * 14.0
    b_fold = np.sin(yy * 0.22 + np.sin(xx * 0.08) * 1.6) * 20.0
    b_stripe = ((yy % 48) < 4).astype(np.float32) * -32.0
    bandana[:, :, 0] += b_weave + b_fold + b_stripe + rng.normal(0, 4.0, (h, w))
    bandana[:, :, 1] += (b_weave + b_fold + b_stripe) * 0.45 + rng.normal(0, 2.5, (h, w))
    bandana[:, :, 2] += (b_weave + b_fold + b_stripe) * 0.38 + rng.normal(0, 2.5, (h, w))

    # 5. Verteidiger dark navy/slate BDU tactical uniform (classic CT blue-slate + ripstop + heavy creases)
    cloth_ver = np.zeros((h, w, 3), dtype=np.float32)
    cloth_ver[:, :] = [46, 68, 102]
    ripstop = (((xx % 8) == 0) | ((yy % 8) == 0)).astype(np.float32) * 6.0
    folds_v = (
        np.sin(yy * 0.15 + np.sin(xx * 0.07) * 1.8) * 14.0
        + np.cos(xx * 0.14) * 6.0
    )
    seam_v2 = ((np.abs(xx - 128) < 2) | ((yy % 56) < 2)).astype(np.float32) * -14.0
    noise_v = rng.normal(0, 3.8, (h, w))
    for c in range(3):
        cloth_ver[:, :, c] += ripstop + folds_v + seam_v2 + noise_v

    # 6. Verteidiger darker slate-blue tactical pants
    pants_ver = cloth_ver * 0.84
    pants_ver[:, :, 0] += (1.0 - yy / h) * -6.0
    pants_ver[:, :, 1] += (1.0 - yy / h) * -8.0
    pants_ver[:, :, 2] += (1.0 - yy / h) * -10.0

    # 7. Verteidiger charcoal-slate padded Kevlar vest (distinct armor panels, MOLLE straps, crisp edges)
    vest_ver = np.zeros((h, w, 3), dtype=np.float32)
    vest_ver[:, :] = [36, 42, 52]
    molle_v = ((yy % 24) < 9).astype(np.float32) * 15.0
    molle_vs = ((yy % 24) == 9).astype(np.float32) * -18.0
    stitch_v = (((xx % 28) < 2) & ((yy % 24) < 9)).astype(np.float32) * -14.0
    panel_border = (
        ((xx < 6) | (xx > 250) | (yy < 6) | (yy > 250) | (np.abs(yy - 128) < 3)).astype(np.float32) * -15.0
    )
    nylon = (((xx % 3) == 0) & ((yy % 3) == 0)).astype(np.float32) * 5.0
    for c in range(3):
        vest_ver[:, :, c] += molle_v + molle_vs + stitch_v + panel_border + nylon + rng.normal(0, 3.2, (h, w))

    # 8. Verteidiger matte ballistic helmet (subtle scuffs + helmet band ridge)
    helmet_ver = np.zeros((h, w, 3), dtype=np.float32)
    helmet_ver[:, :] = [34, 46, 66]
    scuff_h = np.sin(xx * 0.09 + yy * 0.11) * 6.0 + rng.normal(0, 4.0, (h, w))
    band_h = ((yy > 110) & (yy < 138)).astype(np.float32) * -14.0
    for c in range(3):
        helmet_ver[:, :, c] += scuff_h + band_h

    # 9. Verteidiger blue-tinted ballistic goggle visor (classic GoldSrc painted specular reflection!)
    visor_ver = np.zeros((h, w, 3), dtype=np.float32)
    visor_ver[:, :] = [38, 112, 162]
    glint = np.exp(-((xx * 0.7 - yy + 40) ** 2) / 900.0) * 95.0
    glint2 = np.exp(-((xx * 0.7 - yy - 55) ** 2) / 280.0) * 55.0
    visor_ver[:, :, 0] += glint * 0.85 + glint2 * 0.75
    visor_ver[:, :, 1] += glint * 0.95 + glint2 * 0.90
    visor_ver[:, :, 2] += glint * 1.0 + glint2 * 1.0

    # 10. Weathered skin tone (brow/cheek shading for crisp low-poly face readability)
    skin = np.zeros((h, w, 3), dtype=np.float32)
    skin[:, :] = [194, 148, 112]
    skin_shade = np.sin(xx * 0.06) * 8.0 - (1.0 - yy / h) * 16.0 + rng.normal(0, 3.2, (h, w))
    for c in range(3):
        skin[:, :, c] += skin_shade

    # 11. Brushed gunmetal steel (crisp GoldSrc receiver wear)
    gun = np.zeros((h, w, 3), dtype=np.float32)
    gun[:, :] = [54, 58, 66]
    streak = np.sin(xx * 0.30) * 7.0 + np.cos(yy * 0.55) * 4.0 + rng.normal(0, 4.0, (h, w))
    for c in range(3):
        gun[:, :, c] += streak

    # 12. Laminated rifle wood (warm classic AK reddish-brown grain)
    wood = np.zeros((h, w, 3), dtype=np.float32)
    grain = np.sin(yy * 0.22 + np.sin(xx * 0.06) * 3.8) * 22.0 + np.sin(yy * 0.68) * 6.0
    wood[:, :, 0] = 142 + grain + rng.normal(0, 3.0, (h, w))
    wood[:, :, 1] = 76 + grain * 0.58 + rng.normal(0, 2.5, (h, w))
    wood[:, :, 2] = 34 + grain * 0.32 + rng.normal(0, 2.0, (h, w))

    # 13. Heavy combat boot leather (matte black-charcoal with toe scuffs & lace ridges)
    leather = np.zeros((h, w, 3), dtype=np.float32)
    leather[:, :] = [30, 29, 28]
    scuff_l = rng.normal(0, 4.0, (h, w)) + np.sin(xx * 0.14 + yy * 0.12) * 5.0
    laces = ((yy % 18) < 4).astype(np.float32) * 8.0
    for c in range(3):
        leather[:, :, c] += scuff_l + laces

    return {
        "cloth_ang": save_proc_texture("cloth_ang", cloth_ang),
        "pants_ang": save_proc_texture("pants_ang", pants_ang),
        "vest_ang": save_proc_texture("vest_ang", vest_ang),
        "bandana": save_proc_texture("bandana", bandana),
        "cloth_ver": save_proc_texture("cloth_ver", cloth_ver),
        "pants_ver": save_proc_texture("pants_ver", pants_ver),
        "vest_ver": save_proc_texture("vest_ver", vest_ver),
        "helmet_ver": save_proc_texture("helmet_ver", helmet_ver),
        "visor_ver": save_proc_texture("visor_ver", visor_ver),
        "skin": save_proc_texture("skin", skin),
        "gun": save_proc_texture("gun", gun),
        "wood": save_proc_texture("wood", wood),
        "leather": save_proc_texture("leather", leather),
    }


def make_mat(name, base_color=None, tex_path=None, roughness=0.88, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic

    if tex_path is not None:
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        img = bpy.data.images.load(tex_path, check_existing=True)
        img.pack()
        tex_node.image = img
        tex_node.interpolation = "Closest"
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        col = base_color if base_color is not None else (0.5, 0.5, 0.5)
        bsdf.inputs["Base Color"].default_value = (*col, 1.0)

    return mat


def finalize_bmesh_to_obj(
    name,
    bm,
    mat,
    parent=None,
    loc=(0.0, 0.0, 0.0),
    rot=(0.0, 0.0, 0.0),
    smooth=False,
    uv_scale=2.4,
    auto_center=True,
):
    """
    Finalizes a bmesh into a Blender object with triplanar UVs and baked GoldSrc vertex AO.
    When auto_center is True and loc == (0,0,0), recenters vertices around their bounding-box
    center and stores that offset in obj.location so every mesh has a clean centered origin.
    """
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    uv_layer = bm.loops.layers.uv.verify()
    col_layer = bm.loops.layers.color.new("Col")

    if bm.verts:
        xs = [v.co.x for v in bm.verts]
        ys = [v.co.y for v in bm.verts]
        zs = [v.co.z for v in bm.verts]
        zmin, zmax = min(zs), max(zs)
        zspan = max(0.001, zmax - zmin)
        cx = 0.5 * (min(xs) + max(xs))
        cy = 0.5 * (min(ys) + max(ys))
        cz = 0.5 * (zmin + zmax)
    else:
        zmin, zspan = 0.0, 1.0
        cx = cy = cz = 0.0

    # Compute UVs and vertex AO before recentering so gradients stay consistent in local bone space
    for face in bm.faces:
        face.smooth = smooth
        n = face.normal
        # Classic GoldSrc directional lightmap bake: crisp top-front key, deeper undersides
        sun_bias = 0.86 + 0.18 * max(-0.55, n.z * 0.72 + n.y * 0.28)
        for loop in face.loops:
            co = loop.vert.co
            if abs(n.x) > 0.65:
                u, v = co.y * uv_scale, co.z * uv_scale
            elif abs(n.z) > 0.65:
                u, v = co.x * uv_scale, co.y * uv_scale
            else:
                u, v = co.x * uv_scale, co.z * uv_scale
            loop[uv_layer].uv = (u, v)

            t = (co.z - zmin) / zspan
            ao = (0.72 + 0.28 * t) * sun_bias
            ao = max(0.48, min(1.0, ao))
            loop[col_layer] = (ao, ao, ao, 1.0)

    final_loc = loc
    if auto_center and loc == (0.0, 0.0, 0.0) and rot == (0.0, 0.0, 0.0):
        for v in bm.verts:
            v.co.x -= cx
            v.co.y -= cy
            v.co.z -= cz
        final_loc = (cx, cy, cz)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = final_loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def add_lofted_mesh(
    name,
    rings_spec,
    mat,
    parent=None,
    loc=(0.0, 0.0, 0.0),
    rot=(0.0, 0.0, 0.0),
    segments=8,
    cap_bottom=True,
    cap_top=True,
    smooth=False,
    uv_scale=2.4,
    phase_offset=0.0,
    squareness=0.0,
):
    """
    Lofts an angular-organic GoldSrc low-poly mesh through cross-section rings.
    Each entry in rings_spec is:
      (z, rx, ry)
      (z, rx, ry, cx, cy)
      (z, rx, ry, cx, cy, front_bulge, back_bulge)
    squareness in [0..0.4] gives classic chiseled/octagonal tactical chest & pant silhouettes.
    """
    bm = bmesh.new()
    rings = []
    for spec in rings_spec:
        z, rx, ry = spec[0], spec[1], spec[2]
        cx = spec[3] if len(spec) > 3 else 0.0
        cy = spec[4] if len(spec) > 4 else 0.0
        fb = spec[5] if len(spec) > 5 else 1.0
        bb = spec[6] if len(spec) > 6 else 1.0
        ring = []
        for i in range(segments):
            a = (i / segments) * math.tau + phase_offset
            ca = math.cos(a)
            sa = math.sin(a)
            if squareness > 0.0:
                # Superellipse pull toward crisp octagonal corners
                p = 1.0 - squareness
                ca = math.copysign(abs(ca) ** p, ca)
                sa = math.copysign(abs(sa) ** p, sa)
            y_scale = ry * (fb if sa >= 0 else bb)
            ring.append(bm.verts.new((cx + ca * rx, cy + sa * y_scale, z)))
        rings.append(ring)

    for r_i in range(len(rings) - 1):
        rA, rB = rings[r_i], rings[r_i + 1]
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new((rA[i], rA[ni], rB[ni], rB[i]))

    if cap_bottom and len(rings) > 0:
        center_b = bm.verts.new(
            (
                sum(v.co.x for v in rings[0]) / segments,
                sum(v.co.y for v in rings[0]) / segments,
                rings[0][0].co.z,
            )
        )
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new((rings[0][ni], rings[0][i], center_b))

    if cap_top and len(rings) > 0:
        center_t = bm.verts.new(
            (
                sum(v.co.x for v in rings[-1]) / segments,
                sum(v.co.y for v in rings[-1]) / segments,
                rings[-1][0].co.z,
            )
        )
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new((rings[-1][i], rings[-1][ni], center_t))

    return finalize_bmesh_to_obj(name, bm, mat, parent=parent, loc=loc, rot=rot, smooth=smooth, uv_scale=uv_scale)


def add_curved_shell(
    name,
    rings_spec,
    arc_start,
    arc_end,
    thickness,
    mat,
    parent=None,
    loc=(0.0, 0.0, 0.0),
    rot=(0.0, 0.0, 0.0),
    arc_segs=6,
    smooth=False,
):
    """Creates a faceted thick armor/pad/goggle shell spanning [arc_start, arc_end] around Z."""
    bm = bmesh.new()
    outer_rings = []
    inner_rings = []

    for z, rx, ry, cx, cy in rings_spec:
        o_ring = []
        i_ring = []
        for s in range(arc_segs + 1):
            t = s / arc_segs
            a = arc_start + (arc_end - arc_start) * t
            ca, sa = math.cos(a), math.sin(a)
            o_ring.append(bm.verts.new((cx + ca * (rx + thickness), cy + sa * (ry + thickness), z)))
            i_ring.append(bm.verts.new((cx + ca * rx, cy + sa * ry, z)))
        outer_rings.append(o_ring)
        inner_rings.append(i_ring)

    n_rings = len(rings_spec)
    for r in range(n_rings - 1):
        for s in range(arc_segs):
            bm.faces.new((outer_rings[r][s], outer_rings[r][s + 1], outer_rings[r + 1][s + 1], outer_rings[r + 1][s]))
            bm.faces.new((inner_rings[r][s + 1], inner_rings[r][s], inner_rings[r + 1][s], inner_rings[r + 1][s + 1]))

    for s in range(arc_segs):
        bm.faces.new((outer_rings[0][s + 1], outer_rings[0][s], inner_rings[0][s], inner_rings[0][s + 1]))
        bm.faces.new((outer_rings[-1][s], outer_rings[-1][s + 1], inner_rings[-1][s + 1], inner_rings[-1][s]))

    for r in range(n_rings - 1):
        bm.faces.new((outer_rings[r][0], outer_rings[r + 1][0], inner_rings[r + 1][0], inner_rings[r][0]))
        bm.faces.new((outer_rings[r + 1][-1], outer_rings[r][-1], inner_rings[r][-1], inner_rings[r + 1][-1]))

    return finalize_bmesh_to_obj(name, bm, mat, parent=parent, loc=loc, rot=rot, smooth=smooth)


def add_cylinder(
    name,
    r_bot,
    r_top,
    length,
    mat,
    parent=None,
    loc=(0, 0, 0),
    rot=(0, 0, 0),
    segments=8,
    axis="z",
    smooth=False,
):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=r_bot,
        radius2=r_top,
        depth=length,
    )
    if axis == "y":
        bmesh.ops.rotate(bm, verts=bm.verts[:], matrix=Matrix.Rotation(math.pi / 2, 3, "X"))
    elif axis == "x":
        bmesh.ops.rotate(bm, verts=bm.verts[:], matrix=Matrix.Rotation(math.pi / 2, 3, "Y"))
    return finalize_bmesh_to_obj(name, bm, mat, parent=parent, loc=loc, rot=rot, smooth=smooth, auto_center=False)


def add_sculpted_box(
    name,
    size_xyz,
    loc,
    mat,
    parent=None,
    bevel=0.008,
    bevel_segs=1,
    rot=(0, 0, 0),
    taper_top=(1.0, 1.0),
    smooth=False,
):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        sx = size_xyz[0] * (taper_top[0] if v.co.z > 0 else 1.0)
        sy = size_xyz[1] * (taper_top[1] if v.co.z > 0 else 1.0)
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= size_xyz[2]
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=bevel_segs, affect="EDGES")
    return finalize_bmesh_to_obj(name, bm, mat, parent=parent, loc=loc, rot=rot, smooth=smooth, auto_center=False)


def add_faceted_cap(name, radii_xyz, loc, mat, parent=None, rot=(0, 0, 0), smooth=True, segments=10, squareness=0.06):
    """Low-poly anatomical joint cap for shoulders, hips, knees, and elbows (no raw UV spheres)."""
    rx, ry, rz = radii_xyz
    rings = [
        (-rz, rx * 0.46, ry * 0.46),
        (-rz * 0.52, rx * 0.90, ry * 0.90),
        (0.0, rx, ry),
        (rz * 0.52, rx * 0.90, ry * 0.90),
        (rz, rx * 0.46, ry * 0.46),
    ]
    return add_lofted_mesh(
        name,
        rings,
        mat,
        parent=parent,
        loc=loc,
        rot=rot,
        segments=segments,
        smooth=smooth,
        squareness=squareness,
    )


def add_tube_path(name, points, radius, mat, parent=None, segs=6, smooth=False, flat_aspect=1.0):
    """Creates a faceted strap/tube mesh along a 3D polyline (flat_aspect < 1 makes webbing straps!)."""
    bm = bmesh.new()
    pts = [Vector(p) for p in points]
    rings = []
    for idx, p in enumerate(pts):
        if idx == 0:
            tangent = (pts[1] - pts[0]).normalized()
        elif idx == len(pts) - 1:
            tangent = (pts[-1] - pts[-2]).normalized()
        else:
            tangent = (pts[idx + 1] - pts[idx - 1]).normalized()
        up = Vector((0, 0, 1)) if abs(tangent.z) < 0.92 else Vector((1, 0, 0))
        side = tangent.cross(up).normalized()
        ortho = side.cross(tangent).normalized()

        r = radius[idx] if isinstance(radius, (list, tuple)) else radius
        ring = []
        for s in range(segs):
            a = (s / segs) * math.tau + math.pi / segs
            offset = side * (math.cos(a) * r) + ortho * (math.sin(a) * r * flat_aspect)
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for i in range(len(rings) - 1):
        rA, rB = rings[i], rings[i + 1]
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((rA[s], rA[ns], rB[ns], rB[s]))

    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    return finalize_bmesh_to_obj(name, bm, mat, parent=parent, smooth=smooth)


def add_curved_mag(name, mat, parent, loc, width=0.032, depth=0.064, segs=4, length=0.20, curve_angle=0.46):
    """Builds a crisp faceted curved banana magazine extending downward (-Z) and forward (+Y)."""
    bm = bmesh.new()
    rings = []
    hw = width * 0.5
    hd = depth * 0.5
    for i in range(segs + 1):
        t = i / segs
        ang = t * curve_angle
        cy = math.sin(ang) * (length * 0.58)
        cz = -t * length * 0.92
        ca, sa = math.cos(ang), math.sin(ang)
        prof = [
            (-hw, -hd * 0.85),
            (-hw * 0.72, -hd),
            (hw * 0.72, -hd),
            (hw, -hd * 0.85),
            (hw, hd * 0.85),
            (hw * 0.72, hd),
            (-hw * 0.72, hd),
            (-hw, hd * 0.85),
        ]
        ring = []
        for px, py in prof:
            ry = py * ca
            rz = py * sa
            ring.append(bm.verts.new((px, cy + ry, cz + rz)))
        rings.append(ring)

    n = len(rings[0])
    for i in range(segs):
        rA, rB = rings[i], rings[i + 1]
        for s in range(n):
            ns = (s + 1) % n
            bm.faces.new((rA[s], rA[ns], rB[ns], rB[s]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    return finalize_bmesh_to_obj(name, bm, mat, parent=parent, loc=loc, smooth=False, auto_center=False)


def add_pivot(name, loc, parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.05
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def add_goldsrc_combat_boot(side, shin_pivot, m_boots, m_sole):
    """Tapered, natural tactical combat boot grounded strictly at local z = -0.43 (world z = 0.0)."""
    # Laced ankle shaft with natural ankle taper
    add_lofted_mesh(
        f"BootShaft{side}",
        [
            (-0.345, 0.055, 0.066, 0.0, 0.008),
            (-0.278, 0.056, 0.062, 0.0, 0.003),
            (-0.222, 0.062, 0.065, 0.0, 0.001),
        ],
        m_boots,
        parent=shin_pivot,
        segments=10,
        smooth=True,
        squareness=0.10,
        phase_offset=math.pi / 10,
    )
    # Contoured vamp + toe box + heel counter
    add_lofted_mesh(
        f"BootUpper{side}",
        [
            (-0.398, 0.056, 0.126, 0.0, 0.048, 1.05, 0.88),
            (-0.368, 0.052, 0.118, 0.0, 0.042, 1.00, 0.86),
            (-0.342, 0.049, 0.088, 0.0, 0.020, 0.94, 0.88),
            (-0.325, 0.050, 0.066, 0.0, 0.008, 0.94, 0.90),
        ],
        m_boots,
        parent=shin_pivot,
        segments=10,
        smooth=True,
        squareness=0.14,
        phase_offset=math.pi / 10,
    )
    # Crisp lugged combat sole grounded strictly at z = -0.430 (world z = 0.0)
    add_lofted_mesh(
        f"BootSole{side}",
        [
            (-0.430, 0.058, 0.132, 0.0, 0.050, 1.05, 0.90),
            (-0.412, 0.060, 0.135, 0.0, 0.050, 1.05, 0.90),
            (-0.394, 0.058, 0.128, 0.0, 0.048, 1.04, 0.90),
        ],
        m_sole,
        parent=shin_pivot,
        segments=10,
        smooth=False,
        squareness=0.20,
        phase_offset=math.pi / 10,
    )


def add_goldsrc_hand(side, forearm_pivot, m_glove, m_knuckle=None):
    """Natural-proportioned tactical gloved hand with wrist strap, knuckle guard, curled fingers, and thumb."""
    sx = -1.0 if side == "L" else 1.0
    knuckle_mat = m_knuckle if m_knuckle is not None else m_glove
    # Tactical Velcro wrist cuff band
    add_lofted_mesh(
        f"HandWristStrap{side}",
        [
            (-0.234, 0.039, 0.041, 0.0, 0.002),
            (-0.208, 0.040, 0.042, 0.0, 0.000),
        ],
        knuckle_mat,
        parent=forearm_pivot,
        segments=10,
        smooth=True,
        squareness=0.10,
        phase_offset=math.pi / 10,
    )
    # Sculpted metacarpal palm
    add_lofted_mesh(
        f"HandPalm{side}",
        [
            (-0.292, 0.036, 0.038, 0.0, 0.011),
            (-0.260, 0.040, 0.042, 0.0, 0.009),
            (-0.228, 0.036, 0.038, 0.0, 0.003),
            (-0.214, 0.035, 0.037, 0.0, 0.0),
        ],
        m_glove,
        parent=forearm_pivot,
        segments=10,
        smooth=True,
        squareness=0.14,
        phase_offset=math.pi / 10,
    )
    # Molded tactical knuckle guard across back of hand
    add_sculpted_box(
        f"HandKnuckleGuard{side}",
        (0.066, 0.020, 0.022),
        (0.0, -0.022, -0.284),
        knuckle_mat,
        parent=forearm_pivot,
        bevel=0.004,
        bevel_segs=1,
    )
    # Articulated curled finger block + index finger separation
    add_sculpted_box(
        f"HandFingers{side}",
        (0.056, 0.046, 0.058),
        (sx * 0.005, 0.022, -0.308),
        m_glove,
        parent=forearm_pivot,
        bevel=0.010,
        bevel_segs=1,
        rot=(0.44, 0.0, 0.0),
    )
    add_sculpted_box(
        f"HandIndex{side}",
        (0.018, 0.032, 0.048),
        (-sx * 0.021, 0.030, -0.302),
        m_glove,
        parent=forearm_pivot,
        bevel=0.005,
        bevel_segs=1,
        rot=(0.25, 0.0, -sx * 0.12),
    )
    # Opposable thumb wrapping forward around grip
    add_sculpted_box(
        f"HandThumb{side}",
        (0.025, 0.042, 0.042),
        (-sx * 0.034, 0.029, -0.272),
        m_glove,
        parent=forearm_pivot,
        bevel=0.007,
        bevel_segs=1,
        rot=(0.48, 0.0, sx * 0.34),
    )


def build_world_ak74(wpn_mount, m_gun, m_wood, m_metal_dark):
    """Crisp faceted GoldSrc-era AK-74M worldmodel on Angreifer bots."""
    add_sculpted_box("RifleReceiver", (0.046, 0.31, 0.072), (0.0, 0.14, 0.018), m_gun, wpn_mount, bevel=0.005)
    add_lofted_mesh(
        "RifleDustCover",
        [
            (0.048, 0.022, 0.148, 0.0, 0.135),
            (0.066, 0.018, 0.142, 0.0, 0.135),
            (0.073, 0.011, 0.134, 0.0, 0.135),
        ],
        m_metal_dark,
        parent=wpn_mount,
        segments=6,
        smooth=False,
    )
    add_sculpted_box(
        "RifleStock",
        (0.040, 0.24, 0.088),
        (0.0, -0.125, -0.014),
        m_wood,
        wpn_mount,
        bevel=0.006,
        rot=(-0.14, 0.0, 0.0),
        taper_top=(0.86, 0.94),
    )
    add_sculpted_box(
        "RifleButtpad",
        (0.042, 0.024, 0.098),
        (0.0, -0.242, -0.030),
        m_metal_dark,
        wpn_mount,
        bevel=0.004,
        rot=(-0.14, 0.0, 0.0),
    )
    add_cylinder("RifleHandguardLow", 0.026, 0.023, 0.21, m_wood, wpn_mount, loc=(0.0, 0.39, 0.012), axis="y", segments=6)
    add_cylinder("RifleHandguardUp", 0.018, 0.017, 0.17, m_wood, wpn_mount, loc=(0.0, 0.38, 0.042), axis="y", segments=6)
    add_cylinder("RifleBarrel", 0.012, 0.011, 0.34, m_gun, wpn_mount, loc=(0.0, 0.62, 0.022), axis="y", segments=6)
    add_cylinder("RifleGasTube", 0.009, 0.009, 0.14, m_metal_dark, wpn_mount, loc=(0.0, 0.52, 0.046), axis="y", segments=6)
    add_sculpted_box("RifleGasBlock", (0.026, 0.034, 0.044), (0.0, 0.59, 0.034), m_metal_dark, wpn_mount, bevel=0.003)
    add_sculpted_box("RifleFrontSight", (0.018, 0.026, 0.056), (0.0, 0.75, 0.046), m_metal_dark, wpn_mount, bevel=0.002)
    add_cylinder("RifleMuzzle", 0.015, 0.016, 0.050, m_metal_dark, wpn_mount, loc=(0.0, 0.80, 0.022), axis="y", segments=6)
    add_curved_mag("RifleMag", m_wood, wpn_mount, loc=(0.0, 0.23, -0.012), width=0.034, depth=0.064, segs=4, length=0.205, curve_angle=0.48)
    add_sculpted_box(
        "RifleGrip",
        (0.034, 0.050, 0.108),
        (0.0, 0.025, -0.056),
        m_wood,
        wpn_mount,
        bevel=0.006,
        rot=(-0.28, 0.0, 0.0),
    )
    add_sculpted_box("RifleTriggerGuard", (0.016, 0.064, 0.028), (0.0, 0.085, -0.028), m_metal_dark, wpn_mount, bevel=0.002)


def build_world_m4(wpn_mount, m_gun, m_polymer, m_metal_dark):
    """Crisp faceted GoldSrc-era M4-Karabiner worldmodel on Verteidiger bots."""
    add_sculpted_box("RifleReceiver", (0.048, 0.30, 0.074), (0.0, 0.14, 0.018), m_gun, wpn_mount, bevel=0.005)
    add_sculpted_box("CarryTop", (0.028, 0.175, 0.020), (0.0, 0.13, 0.084), m_metal_dark, wpn_mount, bevel=0.003)
    add_sculpted_box("CarryFront", (0.026, 0.028, 0.040), (0.0, 0.20, 0.066), m_metal_dark, wpn_mount, bevel=0.003)
    add_sculpted_box("CarryRear", (0.028, 0.034, 0.040), (0.0, 0.055, 0.066), m_metal_dark, wpn_mount, bevel=0.003)
    add_cylinder("BufferTube", 0.019, 0.019, 0.18, m_gun, wpn_mount, loc=(0.0, -0.09, 0.028), axis="y", segments=6)
    add_sculpted_box(
        "RifleStock",
        (0.046, 0.15, 0.104),
        (0.0, -0.155, -0.002),
        m_polymer,
        wpn_mount,
        bevel=0.006,
        taper_top=(0.82, 0.90),
    )
    add_cylinder("RifleRail", 0.030, 0.028, 0.22, m_polymer, wpn_mount, loc=(0.0, 0.39, 0.024), axis="y", segments=8)
    add_cylinder("RifleBarrel", 0.012, 0.012, 0.30, m_gun, wpn_mount, loc=(0.0, 0.62, 0.024), axis="y", segments=6)
    add_sculpted_box("FrontSight", (0.018, 0.032, 0.062), (0.0, 0.54, 0.054), m_metal_dark, wpn_mount, bevel=0.002)
    add_cylinder("FlashHider", 0.015, 0.015, 0.054, m_metal_dark, wpn_mount, loc=(0.0, 0.78, 0.024), axis="y", segments=6)
    add_curved_mag("RifleMag", m_metal_dark, wpn_mount, loc=(0.0, 0.21, -0.015), width=0.032, depth=0.060, segs=3, length=0.175, curve_angle=0.18)
    add_sculpted_box(
        "RifleGrip",
        (0.034, 0.048, 0.108),
        (0.0, 0.025, -0.056),
        m_polymer,
        wpn_mount,
        bevel=0.006,
        rot=(-0.26, 0.0, 0.0),
    )
    add_sculpted_box("RifleTriggerGuard", (0.016, 0.062, 0.028), (0.0, 0.082, -0.026), m_metal_dark, wpn_mount, bevel=0.002)


def srgb(r, g, b):
    """Converts 0..255 sRGB into Blender linear RGB for Principled BSDF Base Color."""
    return ((r / 255.0) ** 2.2, (g / 255.0) ** 2.2, (b / 255.0) ** 2.2)


def build_soldier(filename, team, tex_paths):
    """
    Builds an original, stocky, broad-shouldered Early-2000s GoldSrc-style tactical soldier.
    Coordinate system in Blender: +Y = forward, +Z = up; grounded strictly at z = 0.0.
    Exported with export_yup=True so in Three.js: -Z = forward, +Y = up, minY = 0.0.
    """
    clear_scene()
    is_ang = team == "angreifer"

    m_cloth = make_mat("Cloth", tex_path=tex_paths["cloth_ang" if is_ang else "cloth_ver"], roughness=0.90)
    m_vest = make_mat("Vest", tex_path=tex_paths["vest_ang" if is_ang else "vest_ver"], roughness=0.84)
    m_pants = make_mat("Pants", tex_path=tex_paths["pants_ang" if is_ang else "pants_ver"], roughness=0.92)
    m_skin = make_mat("Skin", tex_path=tex_paths["skin"], roughness=0.80)
    m_gun = make_mat("Gun", tex_path=tex_paths["gun"], roughness=0.45, metallic=0.52)
    m_metal_dark = make_mat("MetalDark", base_color=srgb(34, 36, 40), roughness=0.48, metallic=0.45)
    m_wood = make_mat("Wood", tex_path=tex_paths["wood"], roughness=0.72)
    m_boots = make_mat("Boots", tex_path=tex_paths["leather"], roughness=0.82)
    m_sole = make_mat("Sole", base_color=srgb(22, 20, 19), roughness=0.94)
    m_glove = make_mat("Glove", base_color=srgb(34, 33, 34), roughness=0.82)

    if is_ang:
        m_headgear = make_mat("Headgear", tex_path=tex_paths["bandana"], roughness=0.86)
        m_hair = make_mat("Hair", base_color=srgb(30, 24, 20), roughness=0.92)
        m_mask = make_mat("Mask", base_color=srgb(42, 40, 34), roughness=0.90)
        m_visor = make_mat("Visor", base_color=srgb(16, 16, 18), roughness=0.14, metallic=0.55)
        m_accent = make_mat("Accent", tex_path=tex_paths["vest_ang"], roughness=0.88)
        m_brass = make_mat("Brass", base_color=srgb(172, 142, 68), roughness=0.40, metallic=0.70)
    else:
        m_headgear = make_mat("Headgear", tex_path=tex_paths["helmet_ver"], roughness=0.68, metallic=0.06)
        m_mask = make_mat("Mask", base_color=srgb(26, 29, 36), roughness=0.90)
        m_visor = make_mat("Visor", tex_path=tex_paths["visor_ver"], roughness=0.18, metallic=0.35)
        m_accent = make_mat("Accent", tex_path=tex_paths["vest_ver"], roughness=0.84)

    # =========================================================================
    # ARTICULATED HIERARCHY (Natural athletic tactical proportions: Pelvis at z = 0.85)
    # =========================================================================
    pelvis_pivot = add_pivot("PelvisPivot", (0.0, 0.0, 0.85))

    # Contoured anatomical pelvis / hips with natural glute & waist curve
    add_lofted_mesh(
        "PelvisMesh",
        [
            (-0.088, 0.142, 0.094, 0.0, -0.006, 0.92, 1.08),
            (-0.025, 0.172, 0.114, 0.0, -0.008, 0.95, 1.14),
            (0.038, 0.168, 0.110, 0.0, -0.004, 0.98, 1.08),
            (0.096, 0.156, 0.102, 0.0, 0.0, 1.0, 1.0),
        ],
        m_pants,
        parent=pelvis_pivot,
        segments=12,
        smooth=True,
        squareness=0.08,
        phase_offset=math.pi / 12,
    )

    # Tactical web belt + buckle
    add_lofted_mesh(
        "Belt",
        [
            (0.056, 0.172, 0.114, 0.0, 0.0),
            (0.084, 0.176, 0.118, 0.0, 0.0),
            (0.110, 0.170, 0.113, 0.0, 0.0),
        ],
        m_boots,
        parent=pelvis_pivot,
        segments=12,
        smooth=False,
        squareness=0.14,
        phase_offset=math.pi / 12,
    )
    add_sculpted_box(
        "BeltBuckle",
        (0.056, 0.032, 0.052),
        (0.0, 0.120, 0.082),
        m_brass if is_ang else m_gun,
        pelvis_pivot,
        bevel=0.005,
    )

    # Hip utility pouches tucked closer to the hips
    for side, sx in [("L", -0.176), ("R", 0.176)]:
        add_sculpted_box(
            f"HipPouch{side}",
            (0.058, 0.094, 0.102),
            (sx, 0.002, 0.044),
            m_accent if is_ang else m_vest,
            pelvis_pivot,
            bevel=0.010,
        )

    # =========================================================================
    # LEGS: Natural hip spacing (x = +-0.106), contoured BDU thighs/calves, smooth knees
    # =========================================================================
    for side, sx in [("L", -0.106), ("R", 0.106)]:
        leg_pivot = add_pivot(f"Leg{side}Pivot", (sx, 0.0, -0.02), pelvis_pivot)  # world z = 0.83
        # Smooth anatomical hip socket bridging pelvis to thigh
        add_faceted_cap(
            f"HipCap{side}",
            (0.090, 0.098, 0.082),
            (-0.008 * (1 if side == "R" else -1), -0.004, 0.008),
            m_pants,
            leg_pivot,
            smooth=True,
            segments=12,
            squareness=0.04,
        )

        # Contoured BDU thigh with natural quadriceps & hamstring taper
        add_lofted_mesh(
            f"Thigh{side}",
            [
                (-0.40, 0.066, 0.072, 0.0, 0.008, 1.06, 0.94),
                (-0.31, 0.076, 0.082, 0.0, 0.008, 1.08, 0.96),
                (-0.18, 0.090, 0.098, 0.0, 0.004, 1.08, 1.04),
                (-0.06, 0.095, 0.102, 0.0, -0.002, 1.02, 1.08),
                (0.03, 0.088, 0.094, 0.0, -0.002, 1.0, 1.02),
            ],
            m_pants,
            parent=leg_pivot,
            segments=12,
            smooth=True,
            squareness=0.06,
            phase_offset=math.pi / 12,
        )

        # Cargo pockets / drop-leg holster fitted smoothly along outer thigh
        if not is_ang and side == "R":
            add_sculpted_box(
                f"Holster{side}",
                (0.048, 0.086, 0.148),
                (0.092, 0.010, -0.175),
                m_boots,
                leg_pivot,
                bevel=0.008,
            )
            for strap_z in (-0.135, -0.215):
                add_lofted_mesh(
                    f"HolsterStrap{side}_{int(-strap_z*100)}",
                    [
                        (strap_z - 0.013, 0.093, 0.100, 0.0, 0.005),
                        (strap_z + 0.013, 0.093, 0.100, 0.0, 0.005),
                    ],
                    m_boots,
                    parent=leg_pivot,
                    segments=12,
                    smooth=True,
                    squareness=0.06,
                    phase_offset=math.pi / 12,
                )
        else:
            p_sign = -1.0 if side == "L" else 1.0
            add_sculpted_box(
                f"CargoPocket{side}",
                (0.038, 0.108, 0.138),
                (p_sign * 0.086, -0.002, -0.185),
                m_pants if is_ang else m_accent,
                leg_pivot,
                bevel=0.009,
            )

        # Smooth anatomical knee joint slightly forward to avoid gaps during crouch/run
        add_faceted_cap(
            f"KneeJoint{side}",
            (0.066, 0.072, 0.068),
            (0.0, 0.010, -0.40),
            m_pants,
            leg_pivot,
            smooth=True,
            segments=12,
            squareness=0.04,
        )
        if not is_ang:
            add_curved_shell(
                f"KneePad{side}",
                [
                    (-0.438, 0.066, 0.072, 0.0, 0.010),
                    (-0.400, 0.070, 0.078, 0.0, 0.015),
                    (-0.356, 0.066, 0.072, 0.0, 0.010),
                ],
                arc_start=math.pi * 0.20,
                arc_end=math.pi * 0.80,
                thickness=0.019,
                mat=m_vest,
                parent=leg_pivot,
                arc_segs=6,
                smooth=False,
            )
            add_lofted_mesh(
                f"KneeStrap{side}",
                [
                    (-0.413, 0.070, 0.075, 0.0, 0.004),
                    (-0.389, 0.070, 0.075, 0.0, 0.004),
                ],
                m_boots,
                parent=leg_pivot,
                segments=10,
                smooth=True,
            )

        # ShinPivot at knee (local z = -0.40 => world z = 0.43)
        shin_pivot = add_pivot(f"Shin{side}Pivot", (0.0, 0.0, -0.40), leg_pivot)

        # Contoured calf + bloused BDU cuff tucking naturally into combat boot
        add_lofted_mesh(
            f"Shin{side}",
            [
                (-0.245, 0.058, 0.063, 0.0, 0.0),
                (-0.212, 0.070, 0.076, 0.0, -0.003, 1.00, 1.06),  # Natural bloused pant cuff over boot top
                (-0.125, 0.070, 0.079, 0.0, -0.008, 0.95, 1.18),  # Calf muscle belly at back
                (-0.030, 0.066, 0.072, 0.0, 0.002, 1.02, 1.02),
                (0.025, 0.062, 0.066, 0.0, 0.004, 1.0, 1.0),
            ],
            m_pants,
            parent=shin_pivot,
            segments=12,
            smooth=True,
            squareness=0.06,
            phase_offset=math.pi / 12,
        )

        # Tapered combat boot grounded strictly at local z = -0.43 (world z = 0.0)
        add_goldsrc_combat_boot(side, shin_pivot, m_boots, m_sole)

    # =========================================================================
    # TORSO: Athletic V-tapered tactical upper body with natural trapezius & neck slope
    # Waist pivot at local z = +0.08 => world z = 0.93
    # =========================================================================
    torso_pivot = add_pivot("TorsoPivot", (0.0, 0.0, 0.08), pelvis_pivot)

    # Natural athletic torso core (tapered waist -> chest/pectorals -> sloping trapezius -> neck base)
    add_lofted_mesh(
        "TorsoCore",
        [
            (-0.020, 0.154, 0.104, 0.0, -0.002, 1.0, 1.02),
            (0.075, 0.164, 0.112, 0.0, 0.004, 1.04, 1.00),
            (0.185, 0.194, 0.126, 0.0, 0.010, 1.12, 1.04),
            (0.295, 0.218, 0.132, 0.0, 0.008, 1.14, 1.06),
            (0.365, 0.214, 0.120, 0.0, 0.002, 1.06, 1.04),
            (0.415, 0.158, 0.098, 0.0, 0.002, 1.02, 1.02),  # Trapezius slope
            (0.455, 0.092, 0.086, 0.0, 0.006, 1.00, 1.00),  # Neck base transition
        ],
        m_cloth,
        parent=torso_pivot,
        segments=12,
        smooth=True,
        squareness=0.10,
        phase_offset=math.pi / 12,
    )

    if is_ang:
        # ---------------------------------------------------------------------
        # ANGREIFER TORSO GEAR: Classic chest rig / ammo bandolier + X-harness
        # ---------------------------------------------------------------------
        add_lofted_mesh(
            "ChestRigBase",
            [
                (0.055, 0.172, 0.122, 0.0, 0.010, 1.08, 1.02),
                (0.145, 0.190, 0.134, 0.0, 0.014, 1.10, 1.04),
                (0.235, 0.198, 0.136, 0.0, 0.012, 1.08, 1.02),
            ],
            m_vest,
            parent=torso_pivot,
            segments=12,
            smooth=False,
            squareness=0.18,
            phase_offset=math.pi / 12,
        )
        # Tactical webbing shoulder straps following the natural shoulder slope
        for s_name, sx in [("RigStrapL", -0.112), ("RigStrapR", 0.112)]:
            add_tube_path(
                s_name,
                [
                    (sx, 0.138, 0.22),
                    (sx, 0.140, 0.33),
                    (sx, 0.088, 0.402),
                    (sx, 0.004, 0.422),
                    (sx, -0.085, 0.398),
                    (sx, -0.132, 0.31),
                    (sx, -0.128, 0.20),
                ],
                radius=0.028,
                mat=m_vest,
                parent=torso_pivot,
                segs=6,
                smooth=False,
                flat_aspect=0.45,
            )
        # Diagonal ammunition bandolier strap across chest
        add_tube_path(
            "AmmoBandolier",
            [
                (-0.144, 0.118, 0.378),
                (-0.055, 0.156, 0.310),
                (0.048, 0.160, 0.242),
                (0.150, 0.132, 0.174),
            ],
            radius=0.022,
            mat=m_boots,
            parent=torso_pivot,
            segs=6,
            smooth=False,
            flat_aspect=0.45,
        )
        # 4 curved-style AK magazine pouches across front rig
        for idx, (px, py, rotz) in enumerate([
            (-0.116, 0.138, 0.34),
            (-0.040, 0.154, 0.10),
            (0.040, 0.154, -0.10),
            (0.116, 0.138, -0.34),
        ]):
            add_sculpted_box(
                f"MagPouch_{idx}",
                (0.056, 0.050, 0.128),
                (px, py, 0.145),
                m_accent,
                torso_pivot,
                bevel=0.008,
                rot=(0.0, 0.0, rotz),
            )
        # Compact canvas desert pack on back
        add_sculpted_box(
            "DesertPack",
            (0.220, 0.105, 0.265),
            (0.0, -0.182, 0.222),
            m_accent,
            torso_pivot,
            bevel=0.018,
            taper_top=(0.88, 0.85),
        )
        # Contoured tactical neck scarf bridging torso to neck smoothly
        add_lofted_mesh(
            "NeckScarf",
            [
                (0.386, 0.128, 0.116, 0.0, 0.014, 1.12, 0.96),
                (0.422, 0.116, 0.106, 0.0, 0.012, 1.08, 0.96),
                (0.454, 0.092, 0.088, 0.0, 0.008, 1.02, 0.98),
            ],
            m_mask,
            parent=torso_pivot,
            segments=12,
            smooth=True,
            squareness=0.08,
        )
    else:
        # ---------------------------------------------------------------------
        # VERTEIDIGER TORSO GEAR: Fitted tactical ballistic vest + collar + radio
        # ---------------------------------------------------------------------
        add_lofted_mesh(
            "VestBody",
            [
                (0.045, 0.178, 0.126, 0.0, 0.008, 1.08, 1.06),
                (0.155, 0.206, 0.142, 0.0, 0.012, 1.12, 1.08),
                (0.285, 0.218, 0.146, 0.0, 0.012, 1.12, 1.08),
                (0.375, 0.194, 0.128, 0.0, 0.006, 1.06, 1.04),
            ],
            m_vest,
            parent=torso_pivot,
            segments=12,
            smooth=False,
            squareness=0.20,
            phase_offset=math.pi / 12,
        )
        # Front & back ballistic armor plate inserts
        add_sculpted_box(
            "FrontPlate",
            (0.246, 0.044, 0.252),
            (0.0, 0.144, 0.232),
            m_vest,
            torso_pivot,
            bevel=0.014,
            taper_top=(0.86, 0.90),
        )
        add_sculpted_box(
            "BackPlate",
            (0.242, 0.040, 0.252),
            (0.0, -0.138, 0.232),
            m_vest,
            torso_pivot,
            bevel=0.014,
            taper_top=(0.88, 0.90),
        )
        # Padded shoulder straps following natural trapezius contour
        for s_name, sx in [("StrapL", -0.118), ("StrapR", 0.118)]:
            add_tube_path(
                s_name,
                [
                    (sx, 0.132, 0.335),
                    (sx, 0.088, 0.410),
                    (sx, 0.004, 0.432),
                    (sx, -0.085, 0.408),
                    (sx, -0.128, 0.335),
                ],
                radius=0.032,
                mat=m_vest,
                parent=torso_pivot,
                segs=6,
                smooth=False,
                flat_aspect=0.52,
            )
        # 3 M4 mag pouches on lower front vest
        for idx, (px, py, rotz) in enumerate([(-0.094, 0.160, 0.22), (0.0, 0.172, 0.0), (0.094, 0.160, -0.22)]):
            add_sculpted_box(
                f"MagPouch_{idx}",
                (0.062, 0.050, 0.118),
                (px, py, 0.140),
                m_accent,
                torso_pivot,
                bevel=0.008,
                rot=(0.0, 0.0, rotz),
            )
        # Contoured ballistic neck collar / gorget
        add_curved_shell(
            "ArmorCollar",
            [
                (0.386, 0.098, 0.096, 0.0, 0.004),
                (0.430, 0.104, 0.102, 0.0, 0.004),
                (0.462, 0.098, 0.096, 0.0, 0.004),
            ],
            arc_start=-math.pi * 0.84,
            arc_end=math.pi * 0.84,
            thickness=0.024,
            mat=m_vest,
            parent=torso_pivot,
            arc_segs=10,
            smooth=False,
        )
        # Tactical back assault pack + shoulder radio & whip antenna
        add_sculpted_box(
            "BackPack",
            (0.226, 0.100, 0.265),
            (0.0, -0.184, 0.218),
            m_vest,
            torso_pivot,
            bevel=0.016,
            taper_top=(0.90, 0.86),
        )
        add_sculpted_box("RadioUnit", (0.060, 0.044, 0.122), (-0.108, -0.168, 0.355), m_gun, torso_pivot, bevel=0.006)
        add_cylinder("RadioAntenna", 0.0055, 0.003, 0.28, m_metal_dark, torso_pivot, loc=(-0.108, -0.168, 0.550), segments=6)

    # =========================================================================
    # HEAD & ICONIC TEAM HEADGEAR (Neck pivot local z = 0.435 => world z = 1.365)
    # =========================================================================
    head_pivot = add_pivot("HeadPivot", (0.0, 0.008, 0.435), torso_pivot)

    # Smooth anatomical neck -> sculpted jawline -> cheekbones -> brow -> cranium
    add_lofted_mesh(
        "HeadAnatomical",
        [
            (-0.028, 0.074, 0.076, 0.0, -0.006),            # Lower neck nestled into collar/scarf
            (0.030, 0.068, 0.072, 0.0, -0.002),             # Mid neck
            (0.072, 0.078, 0.092, 0.0, 0.016, 1.12, 0.88),  # Tapered chin & jawline
            (0.126, 0.092, 0.106, 0.0, 0.015, 1.10, 0.94),  # Cheekbones
            (0.182, 0.096, 0.112, 0.0, 0.008, 1.06, 1.00),  # Brow ridge
            (0.236, 0.098, 0.114, 0.0, -0.003, 1.00, 1.04), # Cranium
            (0.278, 0.080, 0.092, 0.0, -0.006, 1.0, 1.02),
            (0.302, 0.040, 0.046, 0.0, -0.006, 1.0, 1.0),
        ],
        m_skin if is_ang else m_mask,
        parent=head_pivot,
        segments=12,
        smooth=True,
        squareness=0.05,
        phase_offset=math.pi / 12,
    )
    # Contoured nose bridge
    add_sculpted_box(
        "Nose",
        (0.022, 0.030, 0.040),
        (0.0, 0.112, 0.166),
        m_skin if is_ang else m_mask,
        head_pivot,
        bevel=0.006,
        rot=(0.18, 0.0, 0.0),
        smooth=True,
    )

    if is_ang:
        # ---------------------------------------------------------------------
        # ANGREIFER HEAD: Crimson-red headband + trailing tails + dark hair + shades + lower face cloth
        # ---------------------------------------------------------------------
        # Subtle ears on Angreifer silhouette
        for eside, ex in [("L", -0.096), ("R", 0.096)]:
            add_faceted_cap(
                f"Ear{eside}",
                (0.016, 0.022, 0.032),
                (ex, 0.002, 0.162),
                m_skin,
                head_pivot,
                smooth=True,
                segments=8,
                squareness=0.04,
            )
        # Dark lower-face tactical bandana / half-mask over mouth & chin
        add_lofted_mesh(
            "FaceMask",
            [
                (0.066, 0.080, 0.094, 0.0, 0.017, 1.14, 0.90),
                (0.114, 0.094, 0.108, 0.0, 0.017, 1.14, 0.94),
                (0.152, 0.096, 0.110, 0.0, 0.012, 1.10, 0.96),
            ],
            m_mask,
            parent=head_pivot,
            segments=12,
            smooth=True,
            squareness=0.06,
            phase_offset=math.pi / 12,
        )
        # Hair crown above headband
        add_lofted_mesh(
            "HairCrown",
            [
                (0.234, 0.102, 0.116, 0.0, -0.004, 1.02, 1.04),
                (0.278, 0.088, 0.099, 0.0, -0.005, 1.00, 1.02),
                (0.308, 0.052, 0.060, 0.0, -0.005, 1.00, 1.00),
            ],
            m_hair,
            parent=head_pivot,
            segments=12,
            smooth=True,
            squareness=0.06,
            phase_offset=math.pi / 12,
        )
        # Iconic crimson-red tactical headband wrapped across forehead
        add_lofted_mesh(
            "RedHeadband",
            [
                (0.194, 0.108, 0.122, 0.0, 0.006, 1.06, 1.04),
                (0.220, 0.112, 0.126, 0.0, 0.004, 1.06, 1.04),
                (0.248, 0.108, 0.122, 0.0, 0.002, 1.04, 1.04),
            ],
            m_headgear,
            parent=head_pivot,
            segments=12,
            smooth=True,
            squareness=0.08,
            phase_offset=math.pi / 12,
        )
        # Bandana knot + trailing tails at back of head
        add_sculpted_box("BandanaKnot", (0.044, 0.038, 0.040), (0.0, -0.126, 0.216), m_headgear, head_pivot, bevel=0.008)
        add_tube_path(
            "BandanaTailL",
            [(-0.012, -0.128, 0.208), (-0.040, -0.148, 0.154), (-0.058, -0.158, 0.092)],
            radius=[0.017, 0.020, 0.013],
            mat=m_headgear,
            parent=head_pivot,
            segs=5,
            smooth=True,
            flat_aspect=0.45,
        )
        add_tube_path(
            "BandanaTailR",
            [(0.012, -0.128, 0.208), (0.034, -0.144, 0.160), (0.048, -0.152, 0.105)],
            radius=[0.016, 0.019, 0.012],
            mat=m_headgear,
            parent=head_pivot,
            segs=5,
            smooth=True,
            flat_aspect=0.45,
        )
        # Wrap-around tactical sunglasses
        add_curved_shell(
            "TacticalShades",
            [
                (0.166, 0.097, 0.110, 0.0, 0.010),
                (0.184, 0.099, 0.112, 0.0, 0.012),
                (0.199, 0.097, 0.110, 0.0, 0.010),
            ],
            arc_start=math.pi * 0.20,
            arc_end=math.pi * 0.80,
            thickness=0.013,
            mat=m_visor,
            parent=head_pivot,
            arc_segs=8,
            smooth=False,
        )
    else:
        # ---------------------------------------------------------------------
        # VERTEIDIGER HEAD: Classic PASGT/SWAT helmet + reflective blue goggles + headset
        # ---------------------------------------------------------------------
        add_curved_shell(
            "EyeSkinSlit",
            [
                (0.164, 0.094, 0.108, 0.0, 0.010),
                (0.196, 0.096, 0.110, 0.0, 0.010),
            ],
            arc_start=math.pi * 0.26,
            arc_end=math.pi * 0.74,
            thickness=0.006,
            mat=m_skin,
            parent=head_pivot,
            arc_segs=8,
            smooth=True,
        )
        # Smooth contoured PASGT / SWAT Ballistic Helmet dome
        add_lofted_mesh(
            "HelmetShell",
            [
                (0.186, 0.126, 0.140, 0.0, -0.008, 1.04, 1.15),
                (0.216, 0.132, 0.144, 0.0, -0.006, 1.06, 1.12),
                (0.258, 0.124, 0.136, 0.0, -0.004, 1.02, 1.05),
                (0.296, 0.098, 0.110, 0.0, -0.004, 1.00, 1.02),
                (0.322, 0.058, 0.066, 0.0, -0.004, 1.00, 1.00),
                (0.332, 0.020, 0.024, 0.0, -0.004, 1.00, 1.00),
            ],
            m_headgear,
            parent=head_pivot,
            segments=12,
            smooth=True,
            squareness=0.04,
            phase_offset=math.pi / 12,
        )
        add_sculpted_box("HelmetNVGMount", (0.044, 0.030, 0.040), (0.0, 0.140, 0.246), m_gun, head_pivot, bevel=0.004)
        add_curved_shell(
            "GoggleFrame",
            [
                (0.156, 0.098, 0.110, 0.0, 0.010),
                (0.182, 0.102, 0.114, 0.0, 0.012),
                (0.206, 0.098, 0.110, 0.0, 0.010),
            ],
            arc_start=math.pi * 0.18,
            arc_end=math.pi * 0.82,
            thickness=0.018,
            mat=m_metal_dark,
            parent=head_pivot,
            arc_segs=8,
            smooth=False,
        )
        add_curved_shell(
            "GoggleLens",
            [
                (0.164, 0.112, 0.124, 0.0, 0.012),
                (0.182, 0.115, 0.127, 0.0, 0.014),
                (0.198, 0.112, 0.124, 0.0, 0.012),
            ],
            arc_start=math.pi * 0.22,
            arc_end=math.pi * 0.78,
            thickness=0.008,
            mat=m_visor,
            parent=head_pivot,
            arc_segs=8,
            smooth=True,
        )
        # Tactical comms headset ear cups + boom mic
        add_sculpted_box("EarCupL", (0.042, 0.076, 0.088), (-0.116, -0.004, 0.166), m_gun, head_pivot, bevel=0.012)
        add_sculpted_box("EarCupR", (0.042, 0.076, 0.088), (0.116, -0.004, 0.166), m_gun, head_pivot, bevel=0.012)
        add_tube_path(
            "BoomMic",
            [(-0.116, 0.012, 0.148), (-0.096, 0.080, 0.126), (-0.032, 0.120, 0.120)],
            radius=0.0065,
            mat=m_metal_dark,
            parent=head_pivot,
            segs=5,
            smooth=True,
        )

    # =========================================================================
    # ARMS: Natural shoulder width (x = +-0.226), smooth deltoid/elbow joints, tapered sleeves
    # =========================================================================
    for side, sx in [("L", -0.226), ("R", 0.226)]:
        arm_pivot = add_pivot(f"Arm{side}Pivot", (sx, 0.0, 0.365), torso_pivot)  # world z = 1.295

        # Rounded anatomical deltoid cap overlapping slightly inward into torso shoulder socket
        inward_x = 0.016 if side == "L" else -0.016
        add_faceted_cap(
            f"Shoulder{side}",
            (0.078, 0.082, 0.080),
            (inward_x, 0.0, -0.008),
            m_vest if not is_ang else m_cloth,
            arm_pivot,
            smooth=True,
            segments=12,
            squareness=0.04,
        )

        # Tapered athletic upper arm / tactical sleeve
        add_lofted_mesh(
            f"UpperArm{side}",
            [
                (-0.262, 0.050, 0.054, 0.0, 0.0),
                (-0.185, 0.059, 0.064, 0.0, 0.005, 1.08, 1.02),
                (-0.085, 0.066, 0.070, 0.0, 0.003, 1.06, 1.02),
                (-0.006, 0.066, 0.070, 0.0, 0.0, 1.0, 1.0),
            ],
            m_cloth,
            parent=arm_pivot,
            segments=12,
            smooth=True,
            squareness=0.06,
            phase_offset=math.pi / 12,
        )

        # Rolled-up olive sleeve cuff on Angreifer
        if is_ang:
            add_lofted_mesh(
                f"SleeveRoll{side}",
                [
                    (-0.258, 0.058, 0.062, 0.0, 0.0),
                    (-0.232, 0.064, 0.068, 0.0, 0.0),
                    (-0.208, 0.058, 0.062, 0.0, 0.0),
                ],
                m_cloth,
                parent=arm_pivot,
                segments=12,
                smooth=True,
                squareness=0.08,
            )

        # Smooth anatomical elbow joint bridging upper arm & forearm
        add_faceted_cap(
            f"Elbow{side}",
            (0.049, 0.052, 0.050),
            (0.0, -0.005, -0.260),
            m_skin if is_ang else m_cloth,
            arm_pivot,
            smooth=True,
            segments=10,
            squareness=0.04,
        )

        # ForearmPivot at elbow (local z = -0.26)
        forearm_pivot = add_pivot(f"Forearm{side}Pivot", (0.0, 0.0, -0.260), arm_pivot)

        # Tapered athletic forearm (muscular upper forearm -> slimmer wrist)
        add_lofted_mesh(
            f"Forearm{side}",
            [
                (-0.224, 0.036, 0.040, 0.0, 0.0),
                (-0.145, 0.046, 0.050, 0.0, 0.003, 1.06, 1.0),
                (-0.055, 0.052, 0.056, 0.0, 0.002, 1.05, 1.02),
                (0.012, 0.048, 0.050, 0.0, 0.0, 1.0, 1.0),
            ],
            m_skin if is_ang else m_cloth,
            parent=forearm_pivot,
            segments=12,
            smooth=True,
            squareness=0.06,
            phase_offset=math.pi / 12,
        )

        # Tactical elbow pad on Verteidiger
        if not is_ang:
            add_curved_shell(
                f"ElbowPad{side}",
                [
                    (-0.052, 0.052, 0.056, 0.0, 0.0),
                    (-0.010, 0.056, 0.060, 0.0, 0.0),
                    (0.030, 0.052, 0.056, 0.0, 0.0),
                ],
                arc_start=-math.pi * 0.80,
                arc_end=-math.pi * 0.20,
                thickness=0.014,
                mat=m_vest,
                parent=forearm_pivot,
                arc_segs=6,
                smooth=False,
            )

        # Tactile gloved hand
        add_goldsrc_hand(side, forearm_pivot, m_glove, m_sole)

        if side == "R":
            wpn_mount = add_pivot("WeaponMount", (-0.018, 0.034, -0.258), forearm_pivot)
            if is_ang:
                build_world_ak74(wpn_mount, m_gun, m_wood, m_metal_dark)
            else:
                build_world_m4(wpn_mount, m_gun, m_boots, m_metal_dark)

    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_lights=False,
        export_image_format="WEBP",
        export_image_quality=85,
        export_yup=True,
        export_vertex_color="ACTIVE",
    )
    print("Exported", out_path)


def build_c4(filename):
    clear_scene()
    m_pack = make_mat("C4Pack", base_color=(0.56, 0.50, 0.36), roughness=0.88)
    m_tape = make_mat("C4Tape", base_color=(0.12, 0.12, 0.13), roughness=0.72)
    m_case = make_mat("C4Case", base_color=(0.18, 0.20, 0.22), roughness=0.65)
    m_screen = make_mat("C4Screen", base_color=(0.16, 0.42, 0.18), roughness=0.25)
    m_led = make_mat("C4Led", base_color=(0.98, 0.12, 0.08), roughness=0.20)
    m_wire_r = make_mat("C4WireR", base_color=(0.82, 0.14, 0.10), roughness=0.55)
    m_wire_y = make_mat("C4WireY", base_color=(0.88, 0.72, 0.14), roughness=0.55)
    m_brass = make_mat("C4Brass", base_color=(0.74, 0.58, 0.24), roughness=0.35, metallic=0.75)

    add_sculpted_box("PackL", (0.135, 0.21, 0.082), (-0.072, 0.0, 0.041), m_pack, bevel=0.012)
    add_sculpted_box("PackR", (0.135, 0.21, 0.082), (0.072, 0.0, 0.041), m_pack, bevel=0.012)
    add_sculpted_box("StrapL", (0.042, 0.222, 0.088), (-0.082, 0.0, 0.044), m_tape, bevel=0.005)
    add_sculpted_box("StrapR", (0.042, 0.222, 0.088), (0.082, 0.0, 0.044), m_tape, bevel=0.005)
    add_sculpted_box("TimerHousing", (0.115, 0.145, 0.026), (0.0, -0.005, 0.092), m_case, bevel=0.005)
    add_sculpted_box("LcdScreen", (0.082, 0.042, 0.010), (0.0, 0.036, 0.104), m_screen, bevel=0.002)
    for row in range(3):
        for col in range(3):
            add_sculpted_box(
                f"Key_{row}_{col}",
                (0.018, 0.016, 0.008),
                (-0.026 + col * 0.026, -0.012 - row * 0.022, 0.105),
                m_tape,
                bevel=0.002,
            )
    add_faceted_cap("LedDome", (0.012, 0.012, 0.010), (0.044, 0.056, 0.108), m_led)
    add_cylinder("BlastingCap", 0.010, 0.010, 0.045, m_brass, loc=(0.085, 0.065, 0.085), rot=(0.0, 0.5, 0.0), segments=6)
    add_tube_path(
        "WireRed",
        [(0.048, 0.025, 0.096), (0.075, 0.048, 0.120), (0.092, 0.068, 0.098)],
        radius=0.0045,
        mat=m_wire_r,
        segs=5,
        smooth=False,
    )
    add_tube_path(
        "WireYellow",
        [(-0.048, 0.025, 0.096), (-0.078, 0.058, 0.118), (-0.085, 0.082, 0.082)],
        radius=0.0045,
        mat=m_wire_y,
        segs=5,
        smooth=False,
    )

    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_lights=False,
        export_image_format="WEBP",
        export_image_quality=85,
        export_yup=True,
        export_vertex_color="ACTIVE",
    )
    print("Exported", out_path)


textures = make_textures()
build_soldier("soldier_angreifer.glb", "angreifer", textures)
build_soldier("soldier_verteidiger.glb", "verteidiger", textures)
build_c4("bomb_c4.glb")

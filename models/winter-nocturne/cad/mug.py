"""Parametric ceramic mug. Dimensions are in millimetres. Requires CadQuery 2.7."""
from dataclasses import dataclass
from math import exp, sqrt
from pathlib import Path

import cadquery as cq


@dataclass(frozen=True)
class Dimensions:
    height: float = 94.0
    rim_diameter: float = 82.0
    foot_diameter: float = 64.0
    wall: float = 3.2                 # radial distance between the tapered side walls
    floor: float = 5.0
    total_width: float = 115.0        # includes the handle

    @property
    def rim(self):
        return self.rim_diameter / 2

    @property
    def lip_center_z(self):
        return self.height - self.wall / 2

    @property
    def slope(self):
        return (self.rim - (self.foot_diameter / 2 + 0.9)) / (self.lip_center_z - 7)

    def side_radius(self, z):
        return self.rim + (z - self.lip_center_z) * self.slope


def inner_corner(p):
    z = p.floor + 4.0
    r = p.side_radius(z) - p.wall
    return (r - 4, p.floor), (r - 1.65, p.floor), (r - 2.0 * p.slope, z - 2), (r, z)


def body(p):
    foot = p.foot_diameter / 2
    r, t, z = p.rim, p.wall, p.lip_center_z
    a, b, c, d = inner_corner(p)
    section = (cq.Workplane("XZ").moveTo(0, 0).lineTo(foot - 0.9, 0)
        .threePointArc((foot - 0.9 + 0.9 / sqrt(2), 0.9 - 0.9 / sqrt(2)), (foot, 0.9))
        .lineTo(foot, 2.7)
        .bezier([(foot, 4.2), (foot + 0.9 - 1.5 * p.slope, 5.5), (foot + 0.9, 7.0)], includeCurrent=True)
        .lineTo(r, z)
        .threePointArc((r - t / 2, p.height), (r - t, z))
        .lineTo(*d).bezier([c, b, a], includeCurrent=True)
        .lineTo(0, p.floor).close())
    # Put the meridian of the revolved surface opposite the handle joints.
    return section.revolve(360).val().rotate((0, 0, 0), (0, 0, 1), 180)


def capacity(p):
    """Volume of the interior up to the highest point of the rounded lip, in mL."""
    a, b, c, d = inner_corner(p)
    half = p.wall / 2
    middle = p.rim - half
    profile = (cq.Workplane("XZ").moveTo(0, p.floor).lineTo(*a)
        .bezier([b, c, d], includeCurrent=True).lineTo(p.rim - p.wall, p.lip_center_z)
        .threePointArc((middle - half / sqrt(2), p.lip_center_z + half / sqrt(2)),
                       (middle, p.height)).lineTo(0, p.height).close())
    return profile.revolve(360).val().Volume() / 1000


def handle_sections(p):
    upper_z, lower_z = p.height * 0.806, p.height * 0.285
    side = p.total_width - p.rim - 5.5
    upper = (p.side_radius(upper_z) - 1.65, upper_z)
    lower = (p.side_radius(lower_z) - 1.65, lower_z)
    bend = (side, p.height * 0.64)
    curves = [(upper, (side - 16, upper_z), (side, p.height * 0.91), bend),
              (bend, (side, p.height * 0.43), (side - 14, lower_z), lower)]
    for i in range(33):
        t = i / 16
        curve = curves[0 if t < 1 else 1]
        u = t if t < 1 else t - 1
        v = 1 - u
        position = [sum(w * pt[k] for w, pt in zip((v**3, 3*v*v*u, 3*v*u*u, u**3), curve)) for k in (0, 1)]
        tangent = [3*(v*v*(curve[1][k]-curve[0][k]) + 2*v*u*(curve[2][k]-curve[1][k]) + u*u*(curve[3][k]-curve[2][k])) for k in (0, 1)]
        flare = exp(-(min(t, 2-t) / 0.20)**2)
        yield cq.Wire.makeEllipse(6.8 + 1.7*flare, 5.5 + 1.5*flare,
            (position[0], 0, position[1]), (tangent[0], 0, tangent[1]), (0, 1, 0))


def build(p=Dimensions()):
    cup = body(p)
    handle = cq.Solid.makeLoft(list(handle_sections(p)))
    joint = cup.fuse(handle).clean().Solids()[0]
    # The only two short, closed edges on the +X wall surround the fused roots.
    roots = [edge for edge in joint.Edges() if edge.IsClosed() and
             edge.BoundingBox().xmin > 0 and edge.BoundingBox().ylen > 7 and
             edge.BoundingBox().xmax < p.rim + 2]
    if len(roots) != 2:
        raise ValueError("Handle root edges could not be identified for these parameters.")
    mug = joint.fillet(1.6, roots)
    if not mug.isValid() or len(mug.Solids()) != 1:
        raise ValueError("Expected one valid mug solid.")
    return mug


def export(p=Dimensions(), directory=Path(__file__).resolve().parents[1] / "downloads"):
    directory.mkdir(parents=True, exist_ok=True)
    mug = build(p)
    cq.exporters.export(mug, str(directory / "winter-nocturne.step"))
    mug.exportStl(str(directory / "winter-nocturne.stl"), tolerance=0.055,
                  angularTolerance=0.085, relative=False)
    return mug


if __name__ == "__main__":
    model = export()
    from OCP.Bnd import Bnd_Box
    from OCP.BRepBndLib import BRepBndLib
    bounds = Bnd_Box()
    BRepBndLib.AddOptimal_s(model.wrapped, bounds, False, False)
    x0, y0, z0, x1, y1, z1 = bounds.Get()
    print(f"Overall: {x1-x0:.2f} × {y1-y0:.2f} × {z1-z0:.2f} mm")
    print(f"Brim capacity: {capacity(Dimensions()):.2f} mL")

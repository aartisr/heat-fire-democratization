"""Build source-linked illustrations for the plain-language map overlay guide."""
from __future__ import annotations

import json
import os
from pathlib import Path

os.environ.setdefault("MPLCONFIGDIR", "/tmp/urban-heat-matplotlib")
os.environ.setdefault("XDG_CACHE_HOME", "/tmp/urban-heat-cache")
os.environ.setdefault("MPLBACKEND", "Agg")

import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, Rectangle, Polygon
from matplotlib.colors import LinearSegmentedColormap
import numpy as np


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs/map_overlay_guide_assets"
OUT.mkdir(exist_ok=True)
NAVY = "#173247"
RED = "#b43d37"
BLUE = "#188bb2"
TEAL = "#087f77"
PALE = "#edf4f5"


def save(fig, name):
    fig.savefig(OUT / name, dpi=220, bbox_inches="tight", facecolor="white")
    plt.close(fig)


def layer_stack():
    fig, ax = plt.subplots(figsize=(10.5, 4.7))
    ax.set_xlim(0, 12); ax.set_ylim(0, 5); ax.axis("off")
    rows = [
        (3.75, "Place", "Boston outline + map", "Where is this cell?", "#e4ebef"),
        (2.7, "Study array", "Synthetic heat surface", "What values were generated?", "#fbd9b2"),
        (1.65, "Model A", "Red bottleneck cells", "Where is the graph weakly joined?", "#f4c3bf"),
        (0.6, "Model B", "Blue access surface", "How weak is modeled access?", "#bfe6f2"),
    ]
    for y, tag, title, question, color in rows:
        ax.add_patch(Rectangle((.45,y),11.1,.82,facecolor=color,edgecolor="white",linewidth=2))
        ax.text(.7,y+.42,tag.upper(),ha="left",va="center",color=NAVY,weight="bold",fontsize=11)
        ax.text(3.0,y+.42,title,ha="left",va="center",color=NAVY,weight="bold",fontsize=13)
        ax.text(7.35,y+.42,question,ha="left",va="center",color=NAVY,fontsize=11)
    ax.text(.55,4.78,"Four questions, four different kinds of evidence",color=NAVY,weight="bold",fontsize=16)
    save(fig,"01_layer_stack.png")


def polygons(geometry):
    typ=geometry.get("type")
    c=geometry.get("coordinates",[])
    if typ=="Polygon":
        return [c[0]] if c else []
    if typ=="MultiPolygon":
        return [p[0] for p in c if p]
    return []


def actual_boston():
    boundary=json.loads((ROOT/"data/boston_boundary_precise.geojson").read_text())["features"]
    heat=json.loads((ROOT/"data/boston_research_cheeger_bottleneck.geojson").read_text())["features"]
    cool=json.loads((ROOT/"data/boston_research_cooling_access_cells.geojson").read_text())["features"]
    fig,axes=plt.subplots(1,2,figsize=(11,5.2),sharex=True,sharey=True)
    for ax,features,color,title in [(axes[0],heat,RED,"Red: graph bottleneck cells"),(axes[1],cool,BLUE,"Blue: cooling-constraint surface")]:
        for f in boundary:
            for ring in polygons(f["geometry"]):
                ax.add_patch(Polygon(ring,facecolor="#f6f8f8",edgecolor="#728392",linewidth=.55,zorder=1))
        for f in features:
            for ring in polygons(f["geometry"]):
                score=float(f.get("properties",{}).get("cooling_access_score",0))
                alpha=.2+.68*(1-score/100) if color==BLUE else .78
                ax.add_patch(Polygon(ring,facecolor=color,edgecolor="white",linewidth=.22,alpha=alpha,zorder=2))
        ax.set_xlim(-71.20,-70.97);ax.set_ylim(42.22,42.41)
        ax.set_aspect(1.25); ax.axis("off")
        ax.set_title(title,color=NAVY,weight="bold",fontsize=13,pad=10)
    fig.text(.5,.02,"Actual bundled polygons; blue opacity shows lower modeled access. Some grid cells extend beyond the municipal outline.",ha="center",color="#526574",fontsize=9)
    save(fig,"02_boston_overlays.png")


def thermal_demo():
    vals=np.array([[25,26,27,28,29,30],[25,26,27,29,31,33],[24,26,28,30,32,34],[24,25,27,29,31,32],[23,24,26,28,30,31],[22,23,25,27,29,30]],float)
    threshold=float(np.quantile(vals,.85))
    fig,axes=plt.subplots(1,2,figsize=(10.5,4.5))
    cmap=LinearSegmentedColormap.from_list("thermal",["#d8edf2","#f8d297","#d95a43"])
    axes[0].imshow(vals,cmap=cmap,vmin=22,vmax=34)
    axes[1].imshow(np.ones_like(vals),cmap=LinearSegmentedColormap.from_list("gray",["#eff3f4","#eff3f4"]),vmin=0,vmax=1)
    for r in range(6):
        for c in range(6):
            axes[0].text(c,r,str(int(vals[r,c])),ha="center",va="center",color=NAVY,fontsize=10,weight="bold")
            if vals[r,c]>=threshold:
                axes[1].add_patch(Rectangle((c-.48,r-.48),.96,.96,facecolor="#ef8b49",edgecolor="white"))
            axes[1].text(c,r,str(int(vals[r,c])),ha="center",va="center",color=NAVY,fontsize=10,weight="bold")
    for ax,title in zip(axes,["Every cell: estimated surface temperature","Top 15%: heat-corridor flag"]):
        ax.set_xticks([]);ax.set_yticks([]);ax.set_title(title,color=NAVY,weight="bold",fontsize=12)
    fig.text(.5,.02,f"Teaching example only. Threshold = 85th percentile = {threshold:.1f}°C; ties at the threshold are included.",ha="center",color="#526574",fontsize=9)
    save(fig,"03_thermal_threshold.png")


def graph_demo():
    fig,ax=plt.subplots(figsize=(10.5,4.2));ax.axis("off");ax.set_xlim(-.7,5.1);ax.set_ylim(-.8,2.8)
    values=[[2,2,8,8],[2,3,8,9],[2,3,7,9]]
    for r in range(3):
        for c in range(4):
            x=c*1.25;y=(2-r)*1.12
            ax.add_patch(Rectangle((x-.36,y-.35),.72,.7,facecolor="#bfe4df" if c<2 else "#f7d8b8",edgecolor="white"))
            ax.text(x,y,str(values[r][c]),ha="center",va="center",fontsize=16,weight="bold",color=NAVY)
            if c<3:
                ax.plot([x+.38,x+.87],[y,y],color=RED if c==1 else TEAL,lw=2 if c==1 else 5,alpha=.85,zorder=0)
            if r<2:
                ax.plot([x,x],[y-.38,y-.74],color=TEAL,lw=5,alpha=.85,zorder=0)
    ax.plot([1.87,1.87],[-.48,2.53],color=RED,lw=2,linestyle="--")
    ax.text(1.87,2.63,"candidate split",ha="center",color=RED,weight="bold",fontsize=11)
    ax.text(5.0,1.85,"Each square = one map cell",color=NAVY,fontsize=11)
    ax.text(5.0,1.28,"Thick link = stronger model connection",color=TEAL,fontsize=11)
    ax.text(5.0,.71,"Thin link = weaker model connection",color=RED,fontsize=11)
    ax.text(5.0,.14,"Score every divider; keep the lowest",color=NAVY,fontsize=11)
    ax.set_xlim(-.7,8.7)
    save(fig,"04_graph_split.png")


def access_demo():
    fig,ax=plt.subplots(figsize=(10.5,3.7));ax.axis("off");ax.set_xlim(-.7,10.6);ax.set_ylim(-.55,3.1)
    pts={"A":(1,1.5),"B":(3.6,2.35),"C":(3.6,.7),"S":(7,1.5)}
    edges=[("A","B","cost 1",TEAL),("B","S","cost 2",TEAL),("A","C","cost 4",RED),("C","S","cost 4",RED)]
    for u,v,label,color in edges:
        a,b=pts[u],pts[v];ax.plot([a[0],b[0]],[a[1],b[1]],color=color,lw=3,alpha=.8)
        ax.text((a[0]+b[0])/2,(a[1]+b[1])/2+.18,label,ha="center",color=color,fontsize=10,weight="bold")
    for name,(x,y) in pts.items():
        ax.scatter([x],[y],s=1500,color="#bfe4df" if name=="S" else "#e9eff1",edgecolors=NAVY,zorder=3)
        ax.text(x,y,name,ha="center",va="center",fontsize=15,weight="bold",color=NAVY,zorder=4)
    ax.text(7.9,2.18,"S = inferred cool/green sink",color=NAVY,fontsize=11)
    ax.text(7.9,1.5,"Best modeled path: 1 + 2 = 3",color=TEAL,fontsize=11,weight="bold")
    ax.text(7.9,.82,"Other path: 4 + 4 = 8",color=RED,fontsize=11)
    ax.text(.6,.12,"A lower path cost becomes a higher relative access score after normalization.",color=NAVY,fontsize=10)
    save(fig,"05_access_path.png")


if __name__=="__main__":
    layer_stack();actual_boston();thermal_demo();graph_demo();access_demo()
    print(OUT)

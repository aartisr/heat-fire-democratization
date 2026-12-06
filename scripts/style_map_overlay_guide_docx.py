"""Apply readable print styling to the illustrated overlay guide DOCX."""
from __future__ import annotations

from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT=Path(__file__).resolve().parents[1]
PATH=ROOT/"docs/Map_Overlays_Illustrated_Guide.docx"


def set_font(style,size,color="173247",bold=False,before=0,after=6,line=1.15):
    style.font.name="Arial"
    style.font.size=Pt(size)
    style.font.color.rgb=RGBColor.from_string(color)
    style.font.bold=bold
    pf=style.paragraph_format
    pf.space_before=Pt(before)
    pf.space_after=Pt(after)
    pf.line_spacing=line


def main():
    d=Document(PATH)
    sec=d.sections[0]
    sec.page_width=Inches(8.5);sec.page_height=Inches(11)
    sec.left_margin=sec.right_margin=Inches(.82)
    sec.top_margin=Inches(.72);sec.bottom_margin=Inches(.75)
    sec.header_distance=sec.footer_distance=Inches(.36)
    set_font(d.styles["Normal"],10.5,after=7,line=1.18)
    for name,size,before,after in [("Heading 1",16,17,7),("Heading 2",12,11,5),("Heading 3",11,9,4)]:
        set_font(d.styles[name],size,"087f77",True,before,after,1.08)
        d.styles[name].paragraph_format.keep_with_next=True
    set_font(d.styles["Title"],25,"173247",True,0,10,1.05)
    set_font(d.styles["Caption"],9,"526574",False,2,11,1.1)
    if d.paragraphs:
        d.paragraphs[0].style=d.styles["Title"]
    for p in d.paragraphs:
        if p.text.startswith("Figure ") and p.text[7:8].isdigit():
            p.style=d.styles["Caption"]
            p.paragraph_format.keep_together=True
        if p._p.xpath(".//w:drawing"):
            p.alignment=WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_before=Pt(7)
            p.paragraph_format.space_after=Pt(1)
            p.paragraph_format.keep_with_next=True
        if p.style.name=="Normal":
            p.paragraph_format.widow_control=True
    for shape in d.inline_shapes:
        if shape.width>Inches(6.75):
            ratio=Inches(6.75)/shape.width
            shape.width=Inches(6.75)
            shape.height=int(shape.height*ratio)
    for table in d.tables:
        table.autofit=True
        for row_i,row in enumerate(table.rows):
            for cell in row.cells:
                for p in cell.paragraphs:
                    p.paragraph_format.space_after=Pt(3)
                    for run in p.runs:
                        run.font.size=Pt(8.5)
                        if row_i==0:run.bold=True
        table.rows[0]._tr.get_or_add_trPr().append(OxmlElement("w:tblHeader"))
    h=sec.header.paragraphs[0]
    h.text="URBAN HEAT DEMOCRATIZATION  |  MAP OVERLAY GUIDE"
    h.alignment=WD_ALIGN_PARAGRAPH.RIGHT
    for run in h.runs:
        run.font.name="Arial";run.font.size=Pt(7.5)
        run.font.color.rgb=RGBColor.from_string("526574")
    f=sec.footer.paragraphs[0]
    f.alignment=WD_ALIGN_PARAGRAPH.CENTER
    run=f.add_run("Illustrated guide  •  ")
    run.font.size=Pt(8)
    field=OxmlElement("w:fldSimple");field.set(qn("w:instr"),"PAGE")
    f._p.append(field)
    d.core_properties.title="Reading the Urban Heat Map, One Layer at a Time"
    d.core_properties.subject="Illustrated guide to Boston map overlays, calculations, limits, and civic value"
    d.save(PATH)
    print(PATH)


if __name__=="__main__":main()

"""Build transcripts/Transcripts.docx from transcripts/a01.md..a08.md."""
import re
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor

ROOT = Path(__file__).parent
FONT = "Noto Sans Malayalam"

# (file, original WhatsApp filename, duration)
RECORDINGS = [
    ("a01", "WhatsApp Audio 2026-11-26 at 10.57.55 PM", "9:54"),
    ("a02", "WhatsApp Audio 2026-11-26 at 10.58.08 PM", "9:56"),
    ("a03", "WhatsApp Audio 2026-11-26 at 10.58.56 PM", "9:05"),
    ("a04", "WhatsApp Audio 2026-11-26 at 10.59.23 PM", "9:29"),
    ("a05", "WhatsApp Audio 2026-11-26 at 10.59.47 PM", "13:38"),
    ("a06", "WhatsApp Audio 2026-11-26 at 11.00.04 PM", "10:29"),
    ("a07", "WhatsApp Audio 2026-11-26 at 11.00.20 PM", "10:10"),
    ("a08", "WhatsApp Audio 2026-11-26 at 11.00.35 PM", "6:08"),
]
TOPICS = {
    "a01": "Concept, master activity pool, reminders & logs, sleep log, exercise snacking",
    "a02": "Self-care sections, no-harm contract, sleep hygiene & sleep compensation",
    "a03": "User types (patient / professional), supervision levels, reward-based UI",
    "a04": "Avatars, somatic activities & music, CBT section, period + mood tracking",
    "a05": "Emotion tracker, okayness index, journaling, low-effort UI, inner conversations",
    "a06": "Time-point conversations, safety cool-down, grounding (5-4-3-2-1), humour",
    "a07": "Personalised relaxation, revenue model, legal risk, events & workshops",
    "a08": "Group sessions (psychodrama), workshop capacity, outreach (Infopark)",
}


def set_font(run, size=None, bold=False, color=None):
    run.font.name = FONT
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = rpr.makeelement(qn("w:rFonts"), {})
        rpr.append(rfonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rfonts.set(qn(attr), FONT)
    if size:
        run.font.size = Pt(size)
        rpr_cs = rpr.find(qn("w:szCs"))
        if rpr_cs is None:
            rpr_cs = rpr.makeelement(qn("w:szCs"), {})
            rpr.append(rpr_cs)
        rpr_cs.set(qn("w:val"), str(int(size * 2)))
    run.bold = bold
    if color:
        run.font.color.rgb = RGBColor.from_string(color)


def para(doc, text, size=11, bold=False, color=None, align=None, space_after=6):
    p = doc.add_paragraph()
    set_font(p.add_run(text), size, bold, color)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.35
    if align:
        p.alignment = align
    return p


doc = Document()
for s in doc.sections:
    s.left_margin = s.right_margin = Pt(64)

para(doc, "Mental Well-being App — Discussion Transcripts", 20, True, "1F3A5F",
     WD_ALIGN_PARAGRAPH.CENTER, 4)
para(doc, "8 WhatsApp voice recordings of 26 November 2026 (about 78 minutes), transcribed verbatim "
     "with Google AI Studio (Gemini). Malayalam is kept as spoken, with English words as spoken. "
     "Timestamps [mm:ss] are from the start of each recording. Machine transcription — names and "
     "some words may be misheard.", 10, color="555555", align=WD_ALIGN_PARAGRAPH.CENTER, space_after=14)

table = doc.add_table(rows=1, cols=4)
table.style = "Light Grid Accent 1"
for cell, h in zip(table.rows[0].cells, ["#", "Recording", "Length", "Main topics"]):
    cell.text = ""
    set_font(cell.paragraphs[0].add_run(h), 9.5, True)
for i, (key, name, dur) in enumerate(RECORDINGS, 1):
    row = table.add_row().cells
    for cell, val in zip(row, [str(i), name.replace("WhatsApp Audio ", ""), dur, TOPICS[key]]):
        cell.text = ""
        set_font(cell.paragraphs[0].add_run(val), 9)

for i, (key, name, dur) in enumerate(RECORDINGS, 1):
    doc.add_page_break()
    para(doc, f"Recording {i} of 8", 16, True, "1F3A5F", space_after=2)
    para(doc, f"{name}  ·  {dur}  ·  {TOPICS[key]}", 9.5, color="666666", space_after=12)
    text = (ROOT / "transcripts" / f"{key}.md").read_text(encoding="utf-8")
    for block in [b.strip() for b in text.split("\n\n") if b.strip()]:
        m = re.match(r"^\[(\d\d:\d\d)\]\s*(.*)$", block, re.S)
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(8)
        p.paragraph_format.line_spacing = 1.4
        if m:
            set_font(p.add_run(f"[{m.group(1)}]  "), 9.5, True, "1F6F8B")
            block = m.group(2)
        set_font(p.add_run(block), 11)

out = ROOT / "transcripts" / "Wellbeing_App_Discussion_Transcripts.docx"
doc.save(out)
print(out)

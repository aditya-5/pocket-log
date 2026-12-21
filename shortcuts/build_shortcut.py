"""Builds one of Pocket Log's two shortcuts as an unsigned .shortcut file (a plist).

    python shortcuts/build_shortcut.py voice   [out.shortcut]   -> the Siri shortcut
    python shortcuts/build_shortcut.py receipt [out.shortcut]   -> the photo shortcut

iPhones only import signed shortcuts. Without a Mac, sign it with the free
Shortcuty service:

    curl --data-binary @"Spend Test.shortcut" -H "Content-Type: application/octet-stream" \
         -o "Spend Test signed.shortcut" https://sign.shortcuty.app/api/v1/sign

Then import it, test it, rename it, and share it as an iCloud link (see README.md).
The steps each shortcut performs are listed in shortcuts/README.md.
"""
import plistlib, uuid, sys
OBJ = "\ufffc"
def U(): return str(uuid.uuid4()).upper()
def var(name): return {"Value": {"Type": "Variable", "VariableName": name}, "WFSerializationType": "WFTextTokenAttachment"}
def out(name, u): return {"Value": {"OutputName": name, "OutputUUID": u, "Type": "ActionOutput"}, "WFSerializationType": "WFTextTokenAttachment"}
def tokens(parts):
    """parts: list of str or ('var', name) or ('out', name, uuid) -> WFTextTokenString"""
    s, att = "", {}
    for p in parts:
        if isinstance(p, str): s += p; continue
        pos = len(s.encode("utf-16-le")) // 2
        att["{%d, 1}" % pos] = {"Type": "Variable", "VariableName": p[1]} if p[0] == "var" else {"Type": "ActionOutput", "OutputName": p[1], "OutputUUID": p[2]}
        s += OBJ
    return {"Value": {"attachmentsByRange": att, "string": s}, "WFSerializationType": "WFTextTokenString"}
def A(ident, **params): return {"WFWorkflowActionIdentifier": ident, "WFWorkflowActionParameters": params}
def setvar(name, value): return A("is.workflow.actions.setvariable", WFInput=value, WFSerializationType="WFTextTokenAttachment", WFVariableName=name)

kind = sys.argv[1] if len(sys.argv) > 1 else "voice"
u_listen, u_req, u_run, u_ai, u_date, u_pay, u_enc = (U() for _ in range(7))
actions = []
if kind == "voice":
    actions += [
        A("is.workflow.actions.dismisssiri"),
        A("is.workflow.actions.delay", WFDelayTime=2),
        A("is.workflow.actions.dictatetext", CustomOutputName="Listen", UUID=u_listen, WFDictateTextStopListening="On Tap"),
        setvar("transcript", out("Listen", u_listen)),
    ]
    head = "PROMPT:voice\n"
else:
    # Same three choices as the personal Image Pocket Log: Scan screen, Take photo, Choose from Photos (several).
    g_menu, g_none, g_loop, g_empty = U(), U(), U(), U()
    u_shot, u_cam, u_sel, u_t0, u_t1, u_ocr, u_trim, u_ph, u_join, u_div = (U() for _ in range(10))
    cond = lambda g, mode, name=None: A("is.workflow.actions.conditional", GroupingIdentifier=g, WFControlFlowMode=mode, **({"WFCondition": 101, "WFInput": {"Type": "Variable", "Variable": var(name)}} if mode == 0 else {}))
    item = lambda title: A("is.workflow.actions.choosefrommenu", GroupingIdentifier=g_menu, WFControlFlowMode=1, WFMenuItemTitle=title)
    # Siri's panel stays on screen while the shortcut runs. A screenshot can't be taken
    # under it and the shortcut hangs, so close it first, as the personal Pocket Log did.
    actions += [
        A("is.workflow.actions.dismisssiri"),
        A("is.workflow.actions.choosefrommenu", GroupingIdentifier=g_menu, WFControlFlowMode=0, WFMenuItems=["Scan screen", "Take photo", "Choose from Photos", "Cancel"], WFMenuPrompt="Add pictures"),
        item("Scan screen"),
        A("is.workflow.actions.dismisssiri"),
        A("is.workflow.actions.delay", WFDelayTime=2),
        A("is.workflow.actions.takescreenshot", CustomOutputName="Screenshot", UUID=u_shot, WFTakeScreenshotScreenshotType="Full Screen"),
        setvar("photos", out("Screenshot", u_shot)),
        item("Take photo"),
        A("is.workflow.actions.takephoto", CustomOutputName="Photo", UUID=u_cam),
        setvar("photos", out("Photo", u_cam)),
        item("Choose from Photos"),
        A("is.workflow.actions.selectphoto", CustomOutputName="Photos", UUID=u_sel, WFSelectMultiplePhotos=True),
        setvar("photos", out("Photos", u_sel)),
        item("Cancel"),
        A("is.workflow.actions.exit"),
        A("is.workflow.actions.choosefrommenu", GroupingIdentifier=g_menu, WFControlFlowMode=2),
        cond(g_none, 0, "photos"), A("is.workflow.actions.exit"), cond(g_none, 2),
        A("is.workflow.actions.gettext", CustomOutputName="Empty", UUID=u_t0, WFTextActionText=""),
        setvar("transcript", out("Empty", u_t0)),
        A("is.workflow.actions.gettext", CustomOutputName="Empty 2", UUID=u_t1, WFTextActionText=""),
        setvar("divider", out("Empty 2", u_t1)),
        A("is.workflow.actions.repeat.each", GroupingIdentifier=g_loop, WFControlFlowMode=0, WFInput=var("photos")),
        A("is.workflow.actions.extracttextfromimage", CustomOutputName="Picture Text", UUID=u_ocr, WFImage=var("Repeat Item")),
        A("is.workflow.actions.text.trimwhitespace", CustomOutputName="Clean", UUID=u_trim, WFInput=tokens([("out", "Picture Text", u_ocr)])),
        setvar("clean", out("Clean", u_trim)),
        cond(g_empty, 0, "clean"),
        A("is.workflow.actions.gettext", CustomOutputName="Unreadable", UUID=u_ph, WFTextActionText="[Unreadable picture]"),
        setvar("clean", out("Unreadable", u_ph)),
        cond(g_empty, 2),
        A("is.workflow.actions.gettext", CustomOutputName="Joined", UUID=u_join, WFTextActionText=tokens([("var", "transcript"), ("var", "divider"), ("var", "clean")])),
        setvar("transcript", out("Joined", u_join)),
        A("is.workflow.actions.gettext", CustomOutputName="Divider", UUID=u_div, WFTextActionText="\n---NEXT RECEIPT---\n"),
        setvar("divider", out("Divider", u_div)),
        A("is.workflow.actions.repeat.each", GroupingIdentifier=g_loop, WFControlFlowMode=2),
    ]
    head = "PROMPT:receipt\n"
base = "scriptable:///run?scriptName=Pocket%20Core&data="
actions += [
    A("is.workflow.actions.gettext", CustomOutputName="Request", UUID=u_req, WFTextActionText=tokens([head, ("var", "transcript")])),
    setvar("request", out("Request", u_req)),
    A("dk.simonbs.Scriptable.ParameterizedRunScriptIntent", UUID=u_run, fileName="Pocket Core", parameter=var("request"), runInApp=False, ShowWhenRun=False),
    setvar("prompt", out("Output", u_run)),
    A("is.workflow.actions.askllm", CustomOutputName="AskChatGPT", FollowUp=False, UUID=u_ai, WFGenerativeResultType="Text", WFLLMModel="ChatGPT", WFLLMPrompt=tokens([("var", "prompt")])),
    setvar("response", out("AskChatGPT", u_ai)),
    A("is.workflow.actions.format.date", CustomOutputName="FormatDate", UUID=u_date, WFDate={"Value": {"attachmentsByRange": {"{0, 1}": {"Type": "CurrentDate"}}, "string": OBJ}, "WFSerializationType": "WFTextTokenString"}, WFDateFormat="yyyyMMddHHmmssSSS", WFDateFormatStyle="Custom", WFTimeFormatStyle="None"),
    A("is.workflow.actions.gettext", CustomOutputName="Payload", UUID=u_pay, WFTextActionText=tokens(["PL1|", ("out", "FormatDate", u_date), "|", ("var", "response")])),
    setvar("payload", out("Payload", u_pay)),
    A("is.workflow.actions.urlencode", CustomOutputName="UrlEncode", UUID=u_enc, WFEncodeMode="Encode", WFInput=tokens([("var", "payload")])),
    setvar("encoded", out("UrlEncode", u_enc)),
    A("is.workflow.actions.openurl", **{"Show-WFInput": True, "WFInput": tokens([base, ("var", "encoded")])}),
]
shortcut = {
    "WFQuickActionSurfaces": [], "WFWorkflowClientVersion": "5037.0.17", "WFWorkflowHasOutputFallback": False,
    "WFWorkflowHasShortcutInputVariables": False,
    "WFWorkflowIcon": {"WFWorkflowIconGlyphNumber": 61440 if kind == "voice" else 59446, "WFWorkflowIconStartColor": 4282601983 if kind == "voice" else 4251333119},
    "WFWorkflowImportQuestions": [], "WFWorkflowInputContentItemClasses": ["WFStringContentItem"],
    "WFWorkflowMinimumClientVersion": 900, "WFWorkflowMinimumClientVersionString": "900", "WFWorkflowNoInputBehavior": {},
    "WFWorkflowOutputContentItemClasses": [], "WFWorkflowTriggers": [], "WFWorkflowTypes": ["WFWorkflowTypeShowInSearch"],
    "WFWorkflowActions": actions,
}
name = "Spend Test" if kind == "voice" else "Receipt Test"
with open(sys.argv[2] if len(sys.argv) > 2 else name + ".shortcut", "wb") as f:
    plistlib.dump(shortcut, f, fmt=plistlib.FMT_BINARY)
print("wrote", name, len(actions), "actions")

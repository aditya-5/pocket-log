"""Builds an unsigned Spend Test.shortcut (plist). Sign it before importing on iPhone."""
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
    u_sel, u_ocr = U(), U()
    actions += [
        A("is.workflow.actions.selectphoto", CustomOutputName="Photo", UUID=u_sel),
        A("is.workflow.actions.extracttextfromimage", CustomOutputName="ReceiptText", UUID=u_ocr, WFImage=out("Photo", u_sel)),
        setvar("transcript", out("ReceiptText", u_ocr)),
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

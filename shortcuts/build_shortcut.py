"""Builds one of Pocket Log's two shortcuts as an unsigned .shortcut file (a plist).

    python shortcuts/build_shortcut.py voice   [out.shortcut]   -> the Siri shortcut
    python shortcuts/build_shortcut.py receipt [out.shortcut]   -> the photo shortcut (pictures or bank statements)
    python shortcuts/build_shortcut.py applepay [out.shortcut]  -> Apple Pay logging (runs on each Wallet tap)
    python shortcuts/build_shortcut.py all     [out.shortcut]   -> all of them in one: a menu (Speak, Scan screen,
                                                                   Take photo, Choose photos, Bank statement), and
                                                                   Apple Pay taps saved without a menu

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
def flag(word, src, u):
    """Text that is `word` when the variable `src` starts with it, else empty. Lets an If use
    "has any value" instead of comparing text: newer iOS leaves an If's typed comparison
    word blank ("Please choose a value for each parameter in this action")."""
    return A("is.workflow.actions.text.replace", CustomOutputName=word + " Flag", UUID=u, WFInput=tokens([("var", src)]),
             WFReplaceTextFind="^(" + word + ")?[\\s\\S]*$", WFReplaceTextReplace="$1", WFReplaceTextRegularExpression=True, WFReplaceTextCaseSensitive=True)

kind = sys.argv[1] if len(sys.argv) > 1 else "voice"
STATEMENT = {"placeholder": "statement branch"}
SPEAK = {"placeholder": "speak branch"}

def applepay_actions():
    # Runs by itself on every Apple Pay tap (the Wallet trigger is saved in the file; iOS imports
    # it switched off, so people turn on Automation once). Nothing opens on screen:
    #   1. Pocket Core saves the payment to a draft straight away and returns the AI prompt,
    #      or SKIP when it isn't set up or Apple Pay logging is off in Settings.
    #   2. ChatGPT picks the category and writes the note.
    #   3. Pocket Core adds that to the saved payment. If ChatGPT isn't available the shortcut
    #      stops at step 2 and the payment is still in the draft, filled from your rules.
    def tx(prop):
        return {"Type": "ExtensionInput", "Aggrandizements": [{"Type": "WFPropertyVariableAggrandizement", "PropertyName": prop}]}
    def text(parts):
        s, att = "", {}
        for p in parts:
            if isinstance(p, str): s += p; continue
            att["{%d, 1}" % (len(s.encode("utf-16-le")) // 2)] = p; s += OBJ
        return {"Value": {"attachmentsByRange": att, "string": s}, "WFSerializationType": "WFTextTokenString"}
    ref = lambda n, u: {"OutputName": n, "OutputUUID": u, "Type": "ActionOutput"}
    u_id, u_in, u_p, u_ai, u_back, g_skip, u_skip = (U() for _ in range(7))
    run = lambda u, inp: A("dk.simonbs.Scriptable.ParameterizedRunScriptIntent", UUID=u, fileName="Pocket Core", parameter=inp, runInApp=False, ShowWhenRun=False)
    return [
        A("is.workflow.actions.format.date", CustomOutputName="Payment ID", UUID=u_id, WFDate=text([{"Type": "CurrentDate"}]), WFDateFormat="yyyyMMddHHmmssSSS", WFDateFormatStyle="Custom", WFTimeFormatStyle="None"),
        A("is.workflow.actions.gettext", CustomOutputName="Payment", UUID=u_in, WFTextActionText=text(["APPLEPAY\n", ref("Payment ID", u_id), "\n", tx("Amount"), "\n", tx("Merchant"), "\n", tx("Card or Pass")])),
        run(u_p, out("Payment", u_in)),
        # As text, so the If below can compare it with a typed word.
        setvar("prompt", out("Output", u_p)),
        flag("SKIP", "prompt", u_skip),
        setvar("skip", out("SKIP Flag", u_skip)),
        A("is.workflow.actions.conditional", GroupingIdentifier=g_skip, WFControlFlowMode=0, WFCondition=100, WFInput={"Type": "Variable", "Variable": var("skip")}),
        A("is.workflow.actions.exit"),
        A("is.workflow.actions.conditional", GroupingIdentifier=g_skip, WFControlFlowMode=2),
        A("is.workflow.actions.askllm", CustomOutputName="AskChatGPT", FollowUp=False, UUID=u_ai, WFGenerativeResultType="Text", WFLLMModel="ChatGPT", WFLLMPrompt=text([{"Type": "Variable", "VariableName": "prompt"}])),
        A("is.workflow.actions.gettext", CustomOutputName="Answer", UUID=u_back, WFTextActionText=text(["APPLEPAY-AI|", ref("Payment ID", u_id), "|", ref("AskChatGPT", u_ai)])),
        run(U(), out("Answer", u_back)),
    ]
ANY_IN = ["WFAppContentItem", "WFAppStoreAppContentItem", "WFArticleContentItem", "WFContactContentItem", "WFDateContentItem",
          "WFEmailAddressContentItem", "WFFolderContentItem", "WFGenericFileContentItem", "WFImageContentItem", "WFiTunesProductContentItem",
          "WFLocationContentItem", "WFDCMapsLinkContentItem", "WFAVAssetContentItem", "WFPDFContentItem", "WFPhoneNumberContentItem",
          "WFRichTextContentItem", "WFSafariWebPageContentItem", "WFStringContentItem", "WFURLContentItem"]
if kind == "applepay":
    actions = applepay_actions()
    shortcut = {
        "WFQuickActionSurfaces": [], "WFWorkflowClientVersion": "5114.0.8.3", "WFWorkflowHasOutputFallback": False,
        "WFWorkflowHasShortcutInputVariables": True,
        "WFWorkflowIcon": {"WFWorkflowIconGlyphNumber": 59511, "WFWorkflowIconStartColor": 4292093695},
        "WFWorkflowImportQuestions": [], "WFWorkflowInputContentItemClasses": ANY_IN,
        "WFWorkflowMinimumClientVersion": 900, "WFWorkflowMinimumClientVersionString": "900", "WFWorkflowNoInputBehavior": {},
        "WFWorkflowOutputContentItemClasses": [], "WFWorkflowTypes": [],
        "WFWorkflowTriggers": [{"WFTriggerIdentifier": "WFWalletTransactionTrigger", "WFTriggerUUID": U(), "WFTriggerSerializedParameters": {}}],
        "WFWorkflowActions": actions,
    }
    with open(sys.argv[2] if len(sys.argv) > 2 else "Apple Pay Log.shortcut", "wb") as f:
        plistlib.dump(shortcut, f, fmt=plistlib.FMT_BINARY)
    print("wrote Apple Pay Log", len(actions), "actions")
    sys.exit(0)
u_listen = U()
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
    if kind == "all":
        # One shortcut for everything. A Wallet tap hands it the payment, so it saves that
        # quietly and stops; Siri, a tap or the widget hand it nothing, so it shows the menu.
        # Siri reads the menu out, so it isn't closed before it: each choice closes it.
        g_pay = U()
        actions += [
            A("is.workflow.actions.conditional", GroupingIdentifier=g_pay, WFControlFlowMode=0, WFCondition=100,
              WFInput={"Type": "Variable", "Variable": {"Value": {"Type": "ExtensionInput"}, "WFSerializationType": "WFTextTokenAttachment"}}),
            *applepay_actions(),
            A("is.workflow.actions.exit"),
            A("is.workflow.actions.conditional", GroupingIdentifier=g_pay, WFControlFlowMode=2),
            A("is.workflow.actions.choosefrommenu", GroupingIdentifier=g_menu, WFControlFlowMode=0, WFMenuItems=["Speak", "Scan screen", "Take photo", "Choose photos", "Bank statement", "Cancel"], WFMenuPrompt="Pocket Log"),
            item("Speak"),
            SPEAK,
        ]
        photos_title = "Choose photos"
    else:
        actions += [
            A("is.workflow.actions.dismisssiri"),
            A("is.workflow.actions.choosefrommenu", GroupingIdentifier=g_menu, WFControlFlowMode=0, WFMenuItems=["Scan screen", "Take photo", "Choose from Photos", "Bank statement", "Cancel"], WFMenuPrompt="Add pictures"),
        ]
        photos_title = "Choose from Photos"
    actions += [
        item("Scan screen"),
        A("is.workflow.actions.dismisssiri"),
        A("is.workflow.actions.delay", WFDelayTime=2),
        A("is.workflow.actions.takescreenshot", CustomOutputName="Screenshot", UUID=u_shot, WFTakeScreenshotScreenshotType="Full Screen"),
        setvar("photos", out("Screenshot", u_shot)),
        item("Take photo"),
        A("is.workflow.actions.takephoto", CustomOutputName="Photo", UUID=u_cam),
        setvar("photos", out("Photo", u_cam)),
        item(photos_title),
        A("is.workflow.actions.selectphoto", CustomOutputName="Photos", UUID=u_sel, WFSelectMultiplePhotos=True),
        setvar("photos", out("Photos", u_sel)),
        item("Bank statement"),
        STATEMENT,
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
# Shortcuts' name for Apple's on-device model. Set POCKET_DEVICE_MODEL if your iOS names it differently.
import os
DEVICE_MODEL = os.environ.get("POCKET_DEVICE_MODEL", "Apple Intelligence on Device")
def ask_ai():
    """Pocket Core's prompt starts with "@device" when Apple's on-device model should answer
    (Settings → AI model; Auto picks it when offline). Otherwise ChatGPT answers.
    Either way the answer ends up in 'response'. No second Pocket Core call: it never returns."""
    u_rep, u_gpt, u_dev, g, u_f = U(), U(), U(), U(), U()
    return [
        flag("@device", "prompt", u_f),
        setvar("ondevice", out("@device Flag", u_f)),
        A("is.workflow.actions.conditional", GroupingIdentifier=g, WFControlFlowMode=0, WFCondition=100, WFInput={"Type": "Variable", "Variable": var("ondevice")}),
        A("is.workflow.actions.text.replace", CustomOutputName="Device Prompt", UUID=u_rep, WFInput=tokens([("var", "prompt")]), WFReplaceTextFind="@device\n", WFReplaceTextReplace="", WFReplaceTextCaseSensitive=True),
        A("is.workflow.actions.askllm", CustomOutputName="AskOnDevice", FollowUp=False, UUID=u_dev, WFGenerativeResultType="Text", WFLLMModel=DEVICE_MODEL, WFLLMPrompt=tokens([("out", "Device Prompt", u_rep)])),
        setvar("response", out("AskOnDevice", u_dev)),
        A("is.workflow.actions.conditional", GroupingIdentifier=g, WFControlFlowMode=1),
        A("is.workflow.actions.askllm", CustomOutputName="AskChatGPT", FollowUp=False, UUID=u_gpt, WFGenerativeResultType="Text", WFLLMModel="ChatGPT", WFLLMPrompt=tokens([("var", "prompt")])),
        setvar("response", out("AskChatGPT", u_gpt)),
        A("is.workflow.actions.conditional", GroupingIdentifier=g, WFControlFlowMode=2),
    ]
def finish(head):
    """Pocket Core builds the prompt, ChatGPT answers, the review opens in Scriptable."""
    u_req, u_run, u_ai, u_date, u_pay, u_enc = (U() for _ in range(6))
    return [
        A("is.workflow.actions.gettext", CustomOutputName="Request", UUID=u_req, WFTextActionText=tokens([head.replace("\n", "+\n", 1), ("var", "transcript")])),
        setvar("request", out("Request", u_req)),
        A("dk.simonbs.Scriptable.ParameterizedRunScriptIntent", UUID=u_run, fileName="Pocket Core", parameter=var("request"), runInApp=False, ShowWhenRun=False),
        setvar("prompt", out("Output", u_run)),
    ] + ask_ai() + [
        A("is.workflow.actions.format.date", CustomOutputName="FormatDate", UUID=u_date, WFDate={"Value": {"attachmentsByRange": {"{0, 1}": {"Type": "CurrentDate"}}, "string": OBJ}, "WFSerializationType": "WFTextTokenString"}, WFDateFormat="yyyyMMddHHmmssSSS", WFDateFormatStyle="Custom", WFTimeFormatStyle="None"),
        A("is.workflow.actions.gettext", CustomOutputName="Payload", UUID=u_pay, WFTextActionText=tokens(["PL1|", ("out", "FormatDate", u_date), "|", ("var", "response")])),
        setvar("payload", out("Payload", u_pay)),
        A("is.workflow.actions.urlencode", CustomOutputName="UrlEncode", UUID=u_enc, WFEncodeMode="Encode", WFInput=tokens([("var", "payload")])),
        setvar("encoded", out("UrlEncode", u_enc)),
        A("is.workflow.actions.openurl", **{"Show-WFInput": True, "WFInput": tokens([base, ("var", "encoded")])}),
    ]
def finish_saved(head):
    """Like finish, for long replies: Pocket Core saves the reply in the background,
    then opens with only the draft's id, so nothing big goes through a link."""
    u_req, u_run, u_ai, u_date, u_save, u_run2 = (U() for _ in range(6))
    return [
        A("is.workflow.actions.gettext", CustomOutputName="Request", UUID=u_req, WFTextActionText=tokens([head.replace("\n", "+\n", 1), ("var", "transcript")])),
        setvar("request", out("Request", u_req)),
        A("dk.simonbs.Scriptable.ParameterizedRunScriptIntent", UUID=u_run, fileName="Pocket Core", parameter=var("request"), runInApp=False, ShowWhenRun=False),
        setvar("prompt", out("Output", u_run)),
    ] + ask_ai() + [
        A("is.workflow.actions.format.date", CustomOutputName="Draft ID", UUID=u_date, WFDate={"Value": {"attachmentsByRange": {"{0, 1}": {"Type": "CurrentDate"}}, "string": OBJ}, "WFSerializationType": "WFTextTokenString"}, WFDateFormat="yyyyMMddHHmmssSSS", WFDateFormatStyle="Custom", WFTimeFormatStyle="None"),
        setvar("draftid", out("Draft ID", u_date)),
        A("is.workflow.actions.gettext", CustomOutputName="Save", UUID=u_save, WFTextActionText=tokens(["SAVE|", ("var", "draftid"), "|", ("var", "response")])),
        setvar("save", out("Save", u_save)),
        A("dk.simonbs.Scriptable.ParameterizedRunScriptIntent", UUID=u_run2, fileName="Pocket Core", parameter=var("save"), runInApp=False, ShowWhenRun=False),
        A("is.workflow.actions.openurl", **{"Show-WFInput": True, "WFInput": tokens([base + "OPEN%7C", ("var", "draftid")])}),
    ]
SAVED = os.environ.get("POCKET_SAVED") == "1"
if SAVED: finish = finish_saved
actions += finish(head)
if kind == "all":
    # Speak: the same steps as the voice shortcut, finished on their own.
    i = next(k for k, x in enumerate(actions) if x is SPEAK)
    actions[i:i + 1] = [
        A("is.workflow.actions.dismisssiri"),
        A("is.workflow.actions.delay", WFDelayTime=2),
        A("is.workflow.actions.dictatetext", CustomOutputName="Listen", UUID=u_listen, WFDictateTextStopListening="On Tap"),
        setvar("transcript", out("Listen", u_listen)),
    ] + finish("PROMPT:voice\n") + [A("is.workflow.actions.exit")]
if kind in ("receipt", "all"):
    # Bank statement: pick PDF or CSV files, pull their text, and finish here with the
    # statement prompt. Each file goes in by itself (Get Variable), so Get Text from PDF
    # takes it as its input without naming a parameter.
    g_files, g_scan, u_ocr2 = U(), U(), U()
    u_pick, u_item, u_pdf, u_ft, u_fj, u_fd, u_f0, u_f1 = (U() for _ in range(8))
    branch = [
        A("is.workflow.actions.file.select", CustomOutputName="Statements", UUID=u_pick, SelectMultiple=True),
        setvar("files", out("Statements", u_pick)),
        A("is.workflow.actions.gettext", CustomOutputName="Empty F", UUID=u_f0, WFTextActionText=""),
        setvar("transcript", out("Empty F", u_f0)),
        A("is.workflow.actions.gettext", CustomOutputName="Empty F2", UUID=u_f1, WFTextActionText=""),
        setvar("divider", out("Empty F2", u_f1)),
        A("is.workflow.actions.repeat.each", GroupingIdentifier=g_files, WFControlFlowMode=0, WFInput=var("files")),
        A("is.workflow.actions.getvariable", CustomOutputName="File", UUID=u_item, WFVariable=var("Repeat Item")),
        A("is.workflow.actions.gettextfrompdf", CustomOutputName="File Text", UUID=u_pdf, WFInput=var("Repeat Item")),
        A("is.workflow.actions.text.trimwhitespace", CustomOutputName="File Clean", UUID=u_ft, WFInput=tokens([("out", "File Text", u_pdf)])),
        setvar("filetext", out("File Clean", u_ft)),
        # Nothing read (a scanned PDF, or the PDF step got no file): read the pages as
        # pictures instead, with the same text recognition the photo options use.
        A("is.workflow.actions.conditional", GroupingIdentifier=g_scan, WFControlFlowMode=0, WFCondition=101, WFInput={"Type": "Variable", "Variable": var("filetext")}),
        A("is.workflow.actions.extracttextfromimage", CustomOutputName="Page Text", UUID=u_ocr2, WFImage=var("Repeat Item")),
        setvar("filetext", out("Page Text", u_ocr2)),
        A("is.workflow.actions.conditional", GroupingIdentifier=g_scan, WFControlFlowMode=2),
        A("is.workflow.actions.gettext", CustomOutputName="Joined F", UUID=u_fj, WFTextActionText=tokens([("var", "transcript"), ("var", "divider"), ("var", "filetext")])),
        setvar("transcript", out("Joined F", u_fj)),
        A("is.workflow.actions.gettext", CustomOutputName="Divider F", UUID=u_fd, WFTextActionText="\n---NEXT FILE---\n"),
        setvar("divider", out("Divider F", u_fd)),
        A("is.workflow.actions.repeat.each", GroupingIdentifier=g_files, WFControlFlowMode=2),
    ] + finish_saved("PROMPT:statement\n") + [A("is.workflow.actions.exit")]
    i = next(k for k, x in enumerate(actions) if x is STATEMENT)
    actions[i:i + 1] = branch
merged = kind == "all"
shortcut = {
    "WFQuickActionSurfaces": [], "WFWorkflowClientVersion": "5114.0.8.3" if merged else "5037.0.17", "WFWorkflowHasOutputFallback": False,
    "WFWorkflowHasShortcutInputVariables": merged,
    "WFWorkflowIcon": {"WFWorkflowIconGlyphNumber": 61440 if kind in ("voice", "all") else 59446, "WFWorkflowIconStartColor": 4282601983 if kind in ("voice", "all") else 4251333119},
    "WFWorkflowImportQuestions": [], "WFWorkflowInputContentItemClasses": ANY_IN if merged else ["WFStringContentItem"],
    "WFWorkflowMinimumClientVersion": 900, "WFWorkflowMinimumClientVersionString": "900", "WFWorkflowNoInputBehavior": {},
    "WFWorkflowOutputContentItemClasses": [], "WFWorkflowTypes": ["WFWorkflowTypeShowInSearch"],
    "WFWorkflowTriggers": [{"WFTriggerIdentifier": "WFWalletTransactionTrigger", "WFTriggerUUID": U(), "WFTriggerSerializedParameters": {}}] if merged else [],
    "WFWorkflowActions": actions,
}
name = {"voice": "Spend Test", "receipt": "Receipt Test", "all": "Pocket Log Test"}[kind]
with open(sys.argv[2] if len(sys.argv) > 2 else name + ".shortcut", "wb") as f:
    plistlib.dump(shortcut, f, fmt=plistlib.FMT_BINARY)
print("wrote", name, len(actions), "actions")

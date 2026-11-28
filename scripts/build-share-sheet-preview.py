from pathlib import Path
import plistlib
import shutil
import subprocess

root = Path(__file__).resolve().parents[1]
out = Path.home() / ".cache/cosmic-rich-share-preview/ShareSheetPreview.app"
if out.exists(): shutil.rmtree(out)
out.mkdir(parents=True, exist_ok=True)
sdk = subprocess.check_output(["xcrun", "--sdk", "iphonesimulator", "--show-sdk-path"], text=True).strip()
sources = [root / "scripts/share-sheet-preview.swift", *sorted((root / "apps/mobile/ios/ShareExtension").glob("*.swift")),
    *sorted((root / "apps/mobile/modules/share-queue/ios").glob("*.swift"))]
sources = [p for p in sources if p.name != "ShareQueueModule.swift"]
subprocess.run(["xcrun", "--sdk", "iphonesimulator", "swiftc", "-sdk", sdk, "-target", "arm64-apple-ios15.1-simulator", "-D", "DEBUG",
    *[str(p) for p in sources], "-o", str(out / "ShareSheetPreview")], check=True)
info = {"CFBundleIdentifier": "com.cosmicdolphin.ShareSheetPreview", "CFBundleName": "Share sheet preview", "CFBundleExecutable": "ShareSheetPreview",
    "CFBundleVersion": "1", "CFBundleShortVersionString": "1.0", "CFBundlePackageType": "APPL", "LSRequiresIPhoneOS": True,
    "UILaunchScreen": {}, "UISupportedInterfaceOrientations": ["UIInterfaceOrientationPortrait"]}
(out / "Info.plist").write_bytes(plistlib.dumps(info))
resources = [root / "docs/design-system/tokens.json", root / "docs/design-system/share-sheet/assets/article.jpg",
    *[(root / "apps/mobile/assets/fonts") / (name + ".ttf") for name in ["Inter-400", "Inter-600", "SourceSerif4-400", "SourceSerif4-600"]],
    *[(root / "apps/mobile/assets/images") / (name + ".png") for name in ["navigation-mark-charcoal", "navigation-mark-white"]]]
for resource in resources: shutil.copyfile(resource, out / resource.name)
subprocess.run(["codesign", "--force", "--sign", "-", str(out)], check=True)
print(out)

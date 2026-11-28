import UIKit

@main
final class ShareSheetPreviewApp: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    let args = ProcessInfo.processInfo.arguments
    let controller = ShareViewController()
    let result: ShareResult = args.contains("--error") ? .notSaved : args.contains("--queued") ? .queued : args.contains("--duplicate") ? .alreadySaved : .saved
    controller.voiceOverEnabled = { true }
    controller.complete = {}
    if args.contains("--reduced-motion") { controller.reduceMotionEnabled = { true } }
    let link = SharedLink(url: URL(string: "https://www.nasa.gov/image-article/earthrise/"),
      title: args.contains("--long-title") ? "The remarkable story of Earthrise, the photograph that changed how we see our home planet" : "Earthrise",
      description: "Earth rises over the lunar horizon in this view from the Apollo 8 spacecraft.", hasPageMetadata: true)
    let image = args.contains("--no-image") ? nil : UIImage(contentsOfFile: Bundle.main.path(forResource: "article", ofType: "jpg") ?? "")
    let window = UIWindow(frame: UIScreen.main.bounds)
    window.rootViewController = controller
    self.window = window
    controller.presentFixture(SharePreview(link: link, image: image), result: result)
    window.makeKeyAndVisible()
    return true
  }
}

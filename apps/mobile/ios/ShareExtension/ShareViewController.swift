import UIKit
import UniformTypeIdentifiers
import os

final class ShareViewController: UIViewController {
  var capture: ShareCapture?
  var voiceOverEnabled: () -> Bool = { UIAccessibility.isVoiceOverRunning }
  var reduceMotionEnabled: () -> Bool = { UIAccessibility.isReduceMotionEnabled }
  var complete: (() -> Void)?
  var previewLoader: SharePreviewLoading = SharePreviewLoader()
  private let status = UILabel()
  private let titleLabel = UILabel()
  private let domain = UILabel()
  private let detail = UILabel()
  private let descriptionLabel = UILabel()
  private let thumbnail = UIImageView()
  private let previewCard = UIStackView()
  private let logo = UIImageView()
  private let close = UIButton(type: .system)
  private let spinner = UIActivityIndicatorView(style: .medium)
  private let stationarySpinner = UIImageView(image: UIImage(systemName: "circle.dotted"))
  private var started = false
  private var finished = false
  private var closed = false
  private var closeRequested = false
  private var closeTask: Task<Void, Never>?
  private var previewTask: Task<Void, Never>?

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = ShareTheme.color("bg-panel")
    let brand = label("Cosmic Dolphin", font: "body-sm")
    brand.font = ShareTheme.brandFont()
    brand.accessibilityTraits = .header
    brand.textAlignment = .center
    status.font = ShareTheme.font("body")
    status.textColor = ShareTheme.color("fg")
    status.text = "Saving…"
    status.numberOfLines = 0
    status.isAccessibilityElement = true
    status.adjustsFontForContentSizeCategory = true
    status.accessibilityIdentifier = "share-status"
    status.textAlignment = .center
    titleLabel.font = ShareTheme.font("title-2", style: .headline)
    titleLabel.textColor = ShareTheme.color("fg")
    titleLabel.numberOfLines = 0
    titleLabel.adjustsFontForContentSizeCategory = true
    titleLabel.accessibilityTraits = .header
    titleLabel.accessibilityIdentifier = "share-title"
    domain.font = ShareTheme.font("meta", style: .caption1)
    domain.textColor = ShareTheme.color("fg-tertiary")
    domain.numberOfLines = 0
    domain.adjustsFontForContentSizeCategory = true
    domain.accessibilityIdentifier = "share-source"
    detail.font = ShareTheme.font("body-sm")
    detail.textColor = ShareTheme.color("fg-secondary")
    detail.numberOfLines = 0
    detail.adjustsFontForContentSizeCategory = true
    detail.textAlignment = .center
    detail.isHidden = true
    descriptionLabel.font = ShareTheme.font("body-sm")
    descriptionLabel.textColor = ShareTheme.color("fg-secondary")
    descriptionLabel.numberOfLines = 0
    descriptionLabel.adjustsFontForContentSizeCategory = true
    descriptionLabel.accessibilityIdentifier = "share-description"
    thumbnail.contentMode = .scaleAspectFill
    thumbnail.clipsToBounds = true
    thumbnail.isAccessibilityElement = false
    thumbnail.accessibilityIdentifier = "share-thumbnail"
    thumbnail.isHidden = true
    let thumbnailAspect = thumbnail.heightAnchor.constraint(equalTo: thumbnail.widthAnchor, multiplier: 0.5)
    thumbnailAspect.priority = .defaultHigh
    thumbnailAspect.isActive = true
    let articleText = UIStackView(arrangedSubviews: [titleLabel, domain, descriptionLabel])
    articleText.axis = .vertical
    articleText.spacing = ShareTheme.space(2)
    articleText.isLayoutMarginsRelativeArrangement = true
    articleText.directionalLayoutMargins = NSDirectionalEdgeInsets(top: ShareTheme.space(4), leading: ShareTheme.space(4), bottom: ShareTheme.space(4), trailing: ShareTheme.space(4))
    previewCard.addArrangedSubview(thumbnail)
    previewCard.addArrangedSubview(articleText)
    previewCard.axis = .vertical
    previewCard.backgroundColor = ShareTheme.color("bg-subtle")
    previewCard.layer.cornerRadius = ShareTheme.panelRadius
    previewCard.layer.borderWidth = 1
    previewCard.clipsToBounds = true
    previewCard.isHidden = true
    previewCard.accessibilityIdentifier = "share-preview"
    close.setTitle("Close", for: .normal)
    close.accessibilityLabel = "Close"
    close.accessibilityIdentifier = "share-close"
    close.titleLabel?.font = ShareTheme.font("body-sm", maximumScale: 1.3)
    close.titleLabel?.adjustsFontForContentSizeCategory = true
    close.titleLabel?.numberOfLines = 0
    close.setTitleColor(ShareTheme.color("accent-fg"), for: .normal)
    close.backgroundColor = ShareTheme.color("accent-fill")
    close.layer.cornerRadius = ShareTheme.panelRadius
    close.addTarget(self, action: #selector(closePanel), for: .touchUpInside)
    close.heightAnchor.constraint(greaterThanOrEqualToConstant: ShareTheme.touchTarget).isActive = true
    spinner.color = ShareTheme.color("accent")
    spinner.isAccessibilityElement = false
    spinner.accessibilityIdentifier = "share-progress"
    stationarySpinner.contentMode = .center
    stationarySpinner.tintColor = ShareTheme.color("accent")
    stationarySpinner.alpha = 0.6
    stationarySpinner.isAccessibilityElement = false
    stationarySpinner.accessibilityIdentifier = "share-progress-static"
    stationarySpinner.heightAnchor.constraint(equalToConstant: ShareTheme.space(4)).isActive = true
    let artwork = UIView()
    logo.contentMode = .scaleAspectFit
    logo.isAccessibilityElement = false
    logo.accessibilityIdentifier = "share-logo"
    updateLogo()
    logo.translatesAutoresizingMaskIntoConstraints = false
    artwork.addSubview(logo)
    NSLayoutConstraint.activate([
      logo.heightAnchor.constraint(equalToConstant: ShareTheme.space(8) * 2),
      logo.widthAnchor.constraint(equalTo: logo.heightAnchor),
      logo.centerXAnchor.constraint(equalTo: artwork.centerXAnchor),
      logo.topAnchor.constraint(equalTo: artwork.topAnchor),
      logo.bottomAnchor.constraint(equalTo: artwork.bottomAnchor),
    ])
    let stack = UIStackView(arrangedSubviews: [brand, artwork, status, detail, spinner, stationarySpinner, previewCard, close])
    stack.axis = .vertical
    stack.spacing = ShareTheme.space(4)
    let scroll = UIScrollView()
    scroll.translatesAutoresizingMaskIntoConstraints = false
    stack.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(scroll); scroll.addSubview(stack)
    let inset = ShareTheme.space(5)
    NSLayoutConstraint.activate([
      scroll.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor),
      scroll.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor),
      scroll.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
      scroll.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
      stack.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor, constant: inset),
      stack.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor, constant: -inset),
      stack.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor, constant: inset),
      stack.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor, constant: -inset),
      stack.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor, constant: -2 * inset),
    ])
    NotificationCenter.default.addObserver(self, selector: #selector(accessibilityChanged), name: UIAccessibility.reduceMotionStatusDidChangeNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(accessibilityChanged), name: UIAccessibility.voiceOverStatusDidChangeNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(stopPresentation), name: UIApplication.didEnterBackgroundNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(stopPresentation), name: .NSExtensionHostDidEnterBackground, object: nil)
    accessibilityChanged()
    previewCard.layer.borderColor = ShareTheme.color("border").resolvedColor(with: traitCollection).cgColor
  }
  private func label(_ text: String, font: String) -> UILabel {
    let label = UILabel(); label.text = text; label.font = ShareTheme.font(font)
    label.textColor = ShareTheme.color("fg-secondary"); label.numberOfLines = 0
    label.adjustsFontForContentSizeCategory = true
    return label
  }
  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    Task { await start(items: extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []) }
  }
  @MainActor
  func start(items: [NSExtensionItem]) async {
    guard !started else { return }
    started = true
    let began = ProcessInfo.processInfo.systemUptime
    let link = await Self.firstLink(items: items)
    showPreview(SharePreview(link: link))
    if link.url != nil {
      previewTask = Task { [weak self] in
        guard let self, self.view.window != nil else { return }
        let preview = await self.previewLoader.load(link)
        guard !Task.isCancelled, !self.closed, self.view.window != nil else { return }
        self.showPreview(preview)
      }
    }
    let result: ShareResult
    if let capture { result = await capture.save(url: link.url) }
    else if link.url == nil { result = .noURL }
    else if let group = Bundle.main.object(forInfoDictionaryKey: "SharedKeychainAccessGroup") as? String {
      result = await ShareCapture(keychain: SharedKeychain(accessGroup: group)).save(url: link.url)
    } else { result = .notSaved }
    displayResult(result)
    UIAccessibility.post(notification: .announcement, argument: [status.text, detail.text].compactMap { $0 }.joined(separator: ". "))
    let elapsed = (ProcessInfo.processInfo.systemUptime - began) * 1000
    Logger(subsystem: "com.cosmicdolphin.share", category: "capture").notice("status=\(String(describing: result), privacy: .public) elapsed_ms=\(elapsed, privacy: .public)")
    if closeRequested { closePanel() }
    else if [.saved, .alreadySaved, .queued].contains(result), !voiceOverEnabled() {
      closeTask = Task { [weak self] in
        try? await Task.sleep(nanoseconds: 1_500_000_000)
        guard !Task.isCancelled, let self, !self.voiceOverEnabled() else { return }
        self.closePanel()
      }
    }
  }
  private func displayResult(_ result: ShareResult) {
    finished = true
    spinner.stopAnimating()
    spinner.isHidden = true
    stationarySpinner.isHidden = true
    detail.text = nil
    switch result {
    case .saved: status.text = "Saved to Cosmic Dolphin"; detail.text = "You can close the tab now. Cosmic reads it next."
    case .alreadySaved: status.text = "Already in your Library"
    case .queued: status.text = "Saved on this phone. Cosmic reads it when you open the app."
    case .noURL: status.text = "Cosmic Dolphin can only save links"
    case .full: status.text = "Open Cosmic Dolphin to finish saving"
    case .notSaved: status.text = "Couldn’t save this link. Try sharing it again."
    }
    detail.isHidden = detail.text == nil
  }
  #if DEBUG
  func presentFixture(_ preview: SharePreview, result: ShareResult) {
    started = true
    loadViewIfNeeded()
    showPreview(preview)
    displayResult(result)
  }
  #endif
  @objc private func accessibilityChanged() {
    if voiceOverEnabled() { closeTask?.cancel() }
    if finished { return }
    if reduceMotionEnabled() { spinner.stopAnimating(); spinner.isHidden = true; stationarySpinner.isHidden = false }
    else { stationarySpinner.isHidden = true; spinner.isHidden = false; spinner.startAnimating() }
  }
  @objc private func closePanel() {
    // Closing during a request waits for its durable result; it never launches the host.
    if !finished { closeRequested = true; return }
    guard !closed else { return }
    closed = true
    closeTask?.cancel()
    stopPresentation()
    if let complete { complete() }
    else { extensionContext?.completeRequest(returningItems: nil, completionHandler: nil) }
  }
  override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
    super.traitCollectionDidChange(previousTraitCollection)
    if previousTraitCollection?.userInterfaceStyle != traitCollection.userInterfaceStyle { updateLogo() }
    previewCard.layer.borderColor = ShareTheme.color("border").resolvedColor(with: traitCollection).cgColor
  }
  private func updateLogo() {
    let name = traitCollection.userInterfaceStyle == .dark ? "navigation-mark-white" : "navigation-mark-charcoal"
    if let url = Bundle(for: Self.self).url(forResource: name, withExtension: "png") {
      logo.image = UIImage(contentsOfFile: url.path)
    }
  }
  private func showPreview(_ preview: SharePreview) {
    previewCard.isHidden = preview.link.url == nil
    titleLabel.text = preview.link.displayTitle
    domain.text = preview.link.url?.host?.replacingOccurrences(of: "www.", with: "")
    domain.accessibilityLabel = preview.link.url?.absoluteString
    descriptionLabel.text = SharedLink.text(preview.link.description, limit: 280)
    descriptionLabel.isHidden = descriptionLabel.text == nil
    thumbnail.image = preview.image
    thumbnail.isHidden = preview.image == nil
  }
  @objc private func stopPresentation() {
    previewTask?.cancel()
    previewLoader.cancel()
  }
  override func viewDidDisappear(_ animated: Bool) {
    super.viewDidDisappear(animated)
    stopPresentation()
  }
  deinit { closeTask?.cancel(); previewTask?.cancel(); NotificationCenter.default.removeObserver(self) }

  @MainActor
  static func firstLink(items: [NSExtensionItem]) async -> SharedLink {
    for item in items {
      for attachment in item.attachments ?? [] {
        if attachment.hasItemConformingToTypeIdentifier(UTType.propertyList.identifier),
          let payload = try? await attachment.loadItem(forTypeIdentifier: UTType.propertyList.identifier) as? NSDictionary,
          let results = payload[NSExtensionJavaScriptPreprocessingResultsKey] as? NSDictionary,
          let url = SharedLink.webURL(results["baseURI"] as? String) {
          return SharedLink(url: url, title: SharedLink.text(results["title"] as? String) ?? SharedLink.text(item.attributedTitle?.string),
            description: SharedLink.text(results["description"] as? String, limit: 280),
            imageURL: SharedLink.webURL(results["image"] as? String), hasPageMetadata: true)
        }
        if attachment.hasItemConformingToTypeIdentifier(UTType.url.identifier),
          let value = try? await attachment.loadItem(forTypeIdentifier: UTType.url.identifier),
          let url = SharedLink.webURL((value as? URL)?.absoluteString ?? value as? String) {
          return SharedLink(url: url, title: SharedLink.text(item.attributedTitle?.string))
        }
        if attachment.hasItemConformingToTypeIdentifier(UTType.text.identifier),
          let text = try? await attachment.loadItem(forTypeIdentifier: UTType.text.identifier) as? String,
          let regex = try? NSRegularExpression(pattern: "https?://[^\\s<>]+", options: .caseInsensitive) {
          for match in regex.matches(in: text, range: NSRange(text.startIndex..., in: text)) {
            if let range = Range(match.range, in: text), let url = SharedLink.webURL(String(text[range]).trimmingCharacters(in: CharacterSet(charactersIn: ".,);!?"))) { return SharedLink(url: url, title: SharedLink.text(item.attributedTitle?.string)) }
          }
        }
      }
    }
    return SharedLink()
  }
}

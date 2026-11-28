import UIKit
import UniformTypeIdentifiers
import LinkPresentation
import ImageIO

struct SharedLink {
  var url: URL?
  var title: String?
  var description: String?
  var imageURL: URL?
  var hasPageMetadata = false

  static func webURL(_ value: String?) -> URL? {
    guard let value, let url = URL(string: value), ["http", "https"].contains(url.scheme?.lowercased() ?? ""),
      let host = url.host, !host.isEmpty else { return nil }
    return url
  }

  static func text(_ value: String?, limit: Int = 300) -> String? {
    guard let value else { return nil }
    let trimmed = value.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    return trimmed.isEmpty ? nil : String(trimmed.prefix(limit))
  }

  var displayTitle: String {
    if let title = Self.text(title), Self.webURL(title) == nil { return title }
    return url?.host.map { "A link from \($0.replacingOccurrences(of: "www.", with: ""))" } ?? "Shared link"
  }
}

struct SharePreview {
  var link: SharedLink
  var image: UIImage?
}

@MainActor
protocol SharePreviewLoading: AnyObject {
  func load(_ link: SharedLink) async -> SharePreview
  func cancel()
}

@MainActor
final class SharePreviewLoader: SharePreviewLoading {
  private var provider: LPMetadataProvider?
  private let session: URLSession
  private let byteLimit = 2 * 1024 * 1024

  init() {
    let config = URLSessionConfiguration.ephemeral
    config.timeoutIntervalForRequest = 3
    config.timeoutIntervalForResource = 4
    config.httpCookieStorage = nil
    config.httpShouldSetCookies = false
    config.urlCache = nil
    session = URLSession(configuration: config)
  }

  func load(_ link: SharedLink) async -> SharePreview {
    var preview = SharePreview(link: link)
    guard let url = link.url, !Task.isCancelled else { return preview }
    if let imageURL = link.imageURL {
      preview.image = await remoteImage(imageURL)
      return preview
    }
    guard !link.hasPageMetadata else { return preview }
    let provider = LPMetadataProvider()
    provider.timeout = 3
    self.provider = provider
    defer { self.provider = nil }
    guard let metadata = try? await provider.startFetchingMetadata(for: url), !Task.isCancelled else { return preview }
    self.provider = nil
    if SharedLink.text(link.title) == nil || SharedLink.webURL(link.title) != nil {
      preview.link.title = SharedLink.text(metadata.title)
    }
    if let imageProvider = metadata.imageProvider {
      let type = imageProvider.registeredTypeIdentifiers.first { UTType($0)?.conforms(to: .image) == true }
      if let type {
        let data: Data? = await withCheckedContinuation { continuation in
          imageProvider.loadDataRepresentation(forTypeIdentifier: type) { data, _ in continuation.resume(returning: data) }
        }
        if !Task.isCancelled, let data, data.count <= byteLimit { preview.image = Self.thumbnail(data) }
      }
    }
    return preview
  }

  private func remoteImage(_ url: URL) async -> UIImage? {
    do {
      var request = URLRequest(url: url)
      request.setValue("image/*", forHTTPHeaderField: "Accept")
      let (bytes, response) = try await session.bytes(for: request)
      guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode),
        SharedLink.webURL(response.url?.absoluteString) != nil,
        response.mimeType?.hasPrefix("image/") == true,
        response.expectedContentLength <= Int64(byteLimit) else { return nil }
      var data = Data()
      for try await byte in bytes {
        guard !Task.isCancelled, data.count < byteLimit else { return nil }
        data.append(byte)
      }
      return Self.thumbnail(data)
    } catch { return nil }
  }

  static func thumbnail(_ data: Data) -> UIImage? {
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
      let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: 720,
        kCGImageSourceShouldCacheImmediately: true,
      ] as CFDictionary) else { return nil }
    return UIImage(cgImage: image)
  }

  func cancel() { provider?.cancel(); provider = nil; session.invalidateAndCancel() }
}

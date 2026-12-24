import Foundation

/// The one address the app opens, and which pages count as that site.
enum HouseAddress {
    static let live = "https://determined-okapi-225.convex.site/?showroom"

    /// What someone typed, as an address the app will open, or nil. Plain http is only for a computer on the same network.
    static func url(_ typed: String) -> URL? {
        var text = typed.trimmingCharacters(in: .whitespacesAndNewlines)
        if !text.contains("://") {
            let host = URLComponents(string: "http://" + text)?.host ?? ""
            text = (isLocal(host) ? "http://" : "https://") + text
        }
        guard var parts = URLComponents(string: text), let host = parts.host, !host.isEmpty, parts.user == nil, parts.password == nil else { return nil }
        guard parts.scheme == "https" || (parts.scheme == "http" && isLocal(host)) else { return nil }
        if ["", "/"].contains(parts.path), parts.query == nil { parts.path = "/"; parts.query = "showroom" } // else a first visit gets the landing page
        return parts.url
    }

    static func isLocal(_ host: String) -> Bool {
        if host == "localhost" || host.hasSuffix(".local") { return true }
        let n = host.split(separator: ".", omittingEmptySubsequences: false).map { UInt8($0) }
        guard n.count == 4, let a = n[0], let b = n[1], n[2] != nil, n[3] != nil else { return false }
        return a == 10 || a == 127 || (a == 192 && b == 168) || (a == 172 && (16...31).contains(b)) || (a == 169 && b == 254)
    }

    /// Same scheme, host and port: the only pages that may start a scan or be given one.
    static func sameSite(_ a: URL?, _ b: URL?) -> Bool {
        guard let a, let b, let host = a.host?.lowercased() else { return false }
        func port(_ u: URL) -> Int { u.port ?? (u.scheme == "https" ? 443 : 80) }
        return a.scheme == b.scheme && host == b.host?.lowercased() && port(a) == port(b)
    }
}

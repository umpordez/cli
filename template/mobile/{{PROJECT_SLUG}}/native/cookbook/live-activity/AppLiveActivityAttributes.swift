import ActivityKit
import Foundation

@available(iOS 16.1, *)
struct AppLiveActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var remainingSec: Int
    }

    var taskName: String
    var startedAt: Date
}

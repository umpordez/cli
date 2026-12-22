import Foundation

@objc(Hello)
class HelloModule: NSObject {

    @objc func greet(_ name: String) -> String {
        return "Hello, \(name)!"
    }

    @objc func echoAsync(
        _ value: String,
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        DispatchQueue.global().async {
            resolve(value)
        }
    }

    @objc func constantsToExport() -> [AnyHashable: Any] {
        return [
            "platform": "ios",
            "version":  "1.0.0"
        ]
    }

    @objc static func requiresMainQueueSetup() -> Bool {
        return false
    }
}

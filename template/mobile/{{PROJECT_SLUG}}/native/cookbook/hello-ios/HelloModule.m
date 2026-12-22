#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(Hello, NSObject)

RCT_EXTERN_METHOD(greet:(NSString *)name)

RCT_EXTERN_METHOD(echoAsync:(NSString *)value
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)

@end

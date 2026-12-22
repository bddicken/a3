// AppKit integration for the standalone player. The map is a Unity Metal view.
// Only rectangles occupied by the original controls participate in hit testing.
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <math.h>

@interface AcrePanel : WKWebView <WKScriptMessageHandler, WKNavigationDelegate>
@property(nonatomic,strong) NSArray *regions;
@property(nonatomic,strong) NSMutableArray<NSString *> *queue;
@property(nonatomic,strong) NSMutableDictionary<NSString *,NSCursor *> *pointers;
@property(nonatomic,weak) NSView *mapView;
@property(nonatomic,strong) id monitor;
@property(nonatomic,copy) NSString *latest;
@property(nonatomic,copy) NSString *root;
@property(nonatomic) BOOL loaded,busy,editing;
@property(nonatomic) double zoom;
-(BOOL)owns:(NSPoint)windowPoint;
-(void)flush;
@end
static AcrePanel *panel;
static NSString *lastEvent;

@implementation AcrePanel
-(BOOL)acceptsFirstMouse:(NSEvent *)event { return [self owns:event.locationInWindow]; }
-(void)fitControls {
    // A Retina game window's size in points can be half the render resolution.
    double z=MAX(.35,MIN(1,MIN(self.bounds.size.width/1330.,self.bounds.size.height/822.)));
    if(fabs(self.pageZoom-z)>.001)self.pageZoom=z;
}
-(void)setFrameSize:(NSSize)size {
    [super setFrameSize:size];
    if(self.superview)[self fitControls];
}
-(BOOL)owns:(NSPoint)windowPoint {
    if(self.hidden||!self.loaded)return NO;
    NSPoint p=[self convertPoint:windowPoint fromView:nil];
    if(!self.flipped)p.y=self.bounds.size.height-p.y;
    p.x/=self.pageZoom;p.y/=self.pageZoom;
    for(NSArray *r in self.regions){
        if(p.x>=[r[0] doubleValue]&&p.y>=[r[1] doubleValue]&&p.x<[r[2] doubleValue]&&p.y<[r[3] doubleValue])return YES;
    }
    return NO;
}
-(NSView *)hitTest:(NSPoint)p {
    return [self owns:[self.superview convertPoint:p toView:nil]]?[super hitTest:p]:nil;
}
-(void)webView:(WKWebView *)view decidePolicyForNavigationAction:(WKNavigationAction *)action decisionHandler:(void (^)(WKNavigationActionPolicy))done {
    NSURL *url=action.request.URL;
    BOOL local=url.fileURL && [url.path.stringByStandardizingPath isEqualToString:self.root];
    done(local?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);
}
-(void)webViewWebContentProcessDidTerminate:(WKWebView *)webView {
    self.loaded=NO;self.busy=NO;self.editing=NO;
    [webView reload];
}
-(void)userContentController:(WKUserContentController *)user didReceiveScriptMessage:(WKScriptMessage *)m {
    if(!m.frameInfo.mainFrame||![m.body isKindOfClass:NSDictionary.class])return;
    NSDictionary *e=m.body;
    if([e[@"op"] isEqual:@"pointer"]){
        NSData *data=[[NSData alloc] initWithBase64EncodedString:e[@"data"] options:0];
        NSImage *image=[[NSImage alloc] initWithData:data];
        NSImageRep *rep=image.representations.firstObject;
        if(rep.pixelsWide==64&&rep.pixelsHigh==64){
            image.size=NSMakeSize(32,32);
            NSPoint hot=NSMakePoint([e[@"x"] doubleValue],[e[@"y"] doubleValue]);
            self.pointers[e[@"key"]]=[[NSCursor alloc] initWithImage:image hotSpot:hot];
        }
        return;
    }
    // Search is edited in WebKit. Return keyboard control to the scene
    // when the player leaves the field, including via Return or Escape.
    if([e[@"op"] isEqual:@"editing"]){
        self.editing=[e[@"amount"] boolValue];
        if(!self.editing&&self.window.isKeyWindow)[self.window makeFirstResponder:self.mapView];
        return;
    }
    if([e[@"op"] isEqual:@"regions"]){self.regions=e[@"rects"];return;}
    if([e[@"op"] isEqual:@"ready"]){self.loaded=YES;[self flush];}
    NSData *json=[NSJSONSerialization dataWithJSONObject:e options:0 error:nil];
    if(json&&self.queue.count<512)[self.queue addObject:[[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding]];
}
-(void)flush {
    if(!self.loaded||!self.latest||self.busy)return;
    NSString *next=self.latest;
    self.latest=nil;self.busy=YES;
    [self evaluateJavaScript:[NSString stringWithFormat:@"window.paintAcre(%@);void 0",next] completionHandler:^(id val,NSError *err){
        self.busy=NO;
        if(err)NSLog(@"Acre interface %@",err);
        [self flush];
    }];
}
@end

// Return NO inside a WebKit panel, so scrolling a list never moves the map.
static BOOL mapGesture(NSPoint location, NSEventType type, double value, BOOL precise){
    if(!panel || [panel owns:location])return NO;
    panel.zoom+=value*(type==NSEventTypeMagnify?1.62:precise?.0045:.115);
    return YES;
}

// Exercise the actual panel geometry and the same accumulation path in the
// survey player. No events are generated or delivered to the operating system.
int AcreTestZoom(int sample) {
    if(!panel.loaded || ![NSProcessInfo.processInfo.arguments containsObject:@"-acreShots"])return 0;
    NSPoint local=NSMakePoint(NSMidX(panel.bounds),NSMidY(panel.bounds));
    NSPoint centre=[panel convertPoint:local toView:nil];
    if(sample==0){
        if(!panel.regions.count)return 0;
        NSArray *rect=panel.regions.firstObject;
        NSPoint m=NSMakePoint(([rect[0] doubleValue]+[rect[2] doubleValue])*.5*panel.pageZoom,
                              ([rect[1] doubleValue]+[rect[3] doubleValue])*.5*panel.pageZoom);
        if(!panel.flipped)m.y=panel.bounds.size.height-m.y;
        NSPoint overlay=[panel convertPoint:m toView:nil];
        return !mapGesture(overlay,NSEventTypeScrollWheel,31,YES)
            && !mapGesture(overlay,NSEventTypeMagnify,.11,YES);
    }
    if(sample==1)return mapGesture(centre,NSEventTypeScrollWheel,42,YES)
                      && mapGesture(centre,NSEventTypeScrollWheel,38,YES);
    if(sample==2)return mapGesture(centre,NSEventTypeMagnify,-.36/1.62,YES);
    return mapGesture(centre,NSEventTypeScrollWheel,sample==3?3:-3,NO);
}

// All calls originate on the Unity player main thread.
int AcreOpen(const char *path) {
    if(panel)return 1;
    NSWindow *window=NSApp.keyWindow?:NSApp.mainWindow;
    if(!window)for(NSWindow *w in NSApp.windows)if(w.visible&&w.canBecomeMainWindow){window=w;break;}
    if(!window.contentView||![NSThread isMainThread])return 0;
    NSView *target=window.contentView;
    WKWebViewConfiguration *config=[WKWebViewConfiguration new];
    config.preferences.minimumFontSize=0;
    config.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
    panel=[[AcrePanel alloc] initWithFrame:target.bounds configuration:config];
    panel.pointers=[NSMutableDictionary dictionary];
    panel.mapView=[window.firstResponder isKindOfClass:NSView.class]?(NSView *)window.firstResponder:target;panel.queue=[NSMutableArray array];panel.navigationDelegate=panel;
    [config.userContentController addScriptMessageHandler:panel name:@"acre"];
    panel.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;
    [panel setValue:@NO forKey:@"drawsBackground"];
    panel.underPageBackgroundColor=NSColor.clearColor;
    panel.allowsMagnification=NO;
    [target addSubview:panel positioned:NSWindowAbove relativeTo:nil];
    [panel fitControls];
    NSURL *file=[NSURL fileURLWithPath:[NSString stringWithUTF8String:path]];
    panel.root=file.path.stringByStandardizingPath;
    [panel loadFileURL:file allowingReadAccessToURL:file.URLByDeletingLastPathComponent];
    panel.monitor=[NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskScrollWheel|NSEventMaskMagnify|NSEventMaskLeftMouseUp handler:^NSEvent *(NSEvent *e){
        if(!panel||e.window!=panel.window)return e;
        if(e.type==NSEventTypeLeftMouseUp){
            dispatch_async(dispatch_get_main_queue(),^{
                if(!panel.editing&&[panel.window.firstResponder isKindOfClass:NSView.class]&&[(NSView *)panel.window.firstResponder isDescendantOf:panel])
                    [panel.window makeFirstResponder:panel.mapView];
            });
            return e;
        }
        BOOL pinch=e.type==NSEventTypeMagnify;
        BOOL used=mapGesture(e.locationInWindow,e.type,pinch?e.magnification:e.scrollingDeltaY,
                             !pinch && e.hasPreciseScrollingDeltas);
        return used?nil:e;
    }];
    return 1;
}
void AcreClose(void) {
    if(!panel)return;
    if([panel.pointers.allValues containsObject:NSCursor.currentCursor])[NSCursor.arrowCursor set];
    if(panel.monitor)[NSEvent removeMonitor:panel.monitor];
    [panel.configuration.userContentController removeScriptMessageHandlerForName:@"acre"];
    [panel stopLoading]; [panel removeFromSuperview]; panel=nil;
}
int AcreBlocks(void){return [panel owns:panel.window.mouseLocationOutsideOfEventStream];}
// Keep the system pointer outside the game. WebKit manages the cursor over
// its controls, including the text caret in the model search box.
int AcrePointer(const char *key,int apply){
    NSCursor *next=key?panel.pointers[@(key)]:NSCursor.arrowCursor;
    if(!next)return 0;
    NSWindow *window=panel.window;
    if(apply&&window.isKeyWindow&&NSApp.isActive&&NSCursor.currentCursor!=next){
        NSPoint p=window.mouseLocationOutsideOfEventStream;
        if(NSPointInRect([panel convertPoint:p fromView:nil],panel.bounds)&&![panel owns:p])
            [next set];
    }
    return 1;
}
double AcreZoom(void){double d=panel.zoom;panel.zoom=0;return d;}
const char *AcrePoll(void) {
    if(!panel.queue.count)return NULL;
    lastEvent=panel.queue.firstObject;[panel.queue removeObjectAtIndex:0];return lastEvent.UTF8String;
}
void AcrePaint(const char *json) {panel.latest=[NSString stringWithUTF8String:json];[panel flush];}
void AcreShow(int visible){panel.hidden=!visible;}

// Unity captures Metal only. For automated checks, composite the transparent
// control layer above the matching Metal frame at the player's pixel density.
void AcreSnapshot(const char *filename,int pixels) {
    if(!panel||panel.hidden)return;
    NSString *out=[NSString stringWithUTF8String:filename];
    WKSnapshotConfiguration *config=[WKSnapshotConfiguration new];
    config.snapshotWidth=@(pixels/panel.window.backingScaleFactor);
    [panel takeSnapshotWithConfiguration:config completionHandler:^(NSImage *image,NSError *err){
        if(!image){NSLog(@"Acre snapshot %@",err);return;}
        NSBitmapImageRep *rep=[NSBitmapImageRep imageRepWithData:image.TIFFRepresentation];
        [[rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}] writeToFile:out atomically:YES];
    }];
}

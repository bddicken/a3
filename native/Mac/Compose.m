// Standalone player verification: combine the Metal and AppKit captures in pixels.
#import <AppKit/AppKit.h>
int main(int argc,const char *argv[]){
    for(int i=1;i<argc;i++)@autoreleasepool{
        NSString *file=[NSString stringWithUTF8String:argv[i]];
        NSString *out=[file substringToIndex:file.length-@".ui.png".length];
        NSBitmapImageRep *base=(NSBitmapImageRep *)[NSBitmapImageRep imageRepWithContentsOfFile:out];
        NSBitmapImageRep *ui=(NSBitmapImageRep *)[NSBitmapImageRep imageRepWithContentsOfFile:file];
        if(!ui||!base)return 2;
        NSSize size=NSMakeSize(base.pixelsWide,base.pixelsHigh);
        base.size=size;
        NSGraphicsContext *context=[NSGraphicsContext graphicsContextWithBitmapImageRep:base];
        if(!context)return 3;
        [NSGraphicsContext saveGraphicsState];
        NSGraphicsContext.currentContext=context;
        [ui drawInRect:NSMakeRect(0,0,size.width,size.height) fromRect:NSZeroRect operation:NSCompositingOperationSourceOver fraction:1 respectFlipped:NO hints:nil];
        [NSGraphicsContext restoreGraphicsState];
        if(![[base representationUsingType:NSBitmapImageFileTypePNG properties:@{}] writeToFile:out atomically:YES])return 4;
    }
    return 0;
}

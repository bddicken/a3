// Read the same fixed-size sRGB image in the live-player motion checks.
#import <Cocoa/Cocoa.h>
#include <math.h>

enum { width=1440, height=900 };
static CGContextRef readFrame(NSString *directory, NSString *name, int i) {
    NSString *file=[NSString stringWithFormat:@"%@/%@%04d.png",directory,name,i];
    NSBitmapImageRep *img=(NSBitmapImageRep *)[NSBitmapImageRep imageRepWithContentsOfFile:file];
    if(!img||img.pixelsWide!=width||img.pixelsHigh!=height){
        NSLog(@"Missing or incorrectly sized frame %@",file);
        return NULL;
    }
    CGColorSpaceRef space=CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    CGContextRef ctx=CGBitmapContextCreate(NULL,width,height,8,4*width,space,
        kCGImageAlphaNoneSkipLast|kCGBitmapByteOrder32Big);
    CGColorSpaceRelease(space);
    if(ctx)CGContextDrawImage(ctx,CGRectMake(0,0,width,height),img.CGImage);
    return ctx;
}
static NSDictionary *readTakes(const char *path) {
    NSData *data=[NSData dataWithContentsOfFile:[NSString stringWithUTF8String:path]];
    if(!data)return nil;
    NSDictionary *script=[NSJSONSerialization JSONObjectWithData:data options:0 error:NULL];
    if([script[@"every"] intValue]<1||[script[@"takes"] count]!=3)return nil;
    return script;
}

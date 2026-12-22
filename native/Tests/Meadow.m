// Run on a fixed daylight view, with gameplay paused and shader time live.
// Compare change inside a large patch to movement at a grass blade's scale.
#import <Cocoa/Cocoa.h>
#include <math.h>

enum { columns=24, rows=7, side=32, count=columns*rows };
typedef struct { double mean, m2; } Sample;
static void add(Sample *s, double value, int n) {
    double delta=value-s->mean;
    s->mean+=delta/n;
    s->m2+=delta*(value-s->mean);
}
static double luma(const unsigned char *p) {
    return .2126*p[0]+.7152*p[1]+.0722*p[2];
}
static bool check(NSString *directory, NSDictionary *take, int every) {
    NSString *name=take[@"name"];
    bool close=[name isEqualToString:@"blades"];
    Sample patch[count]={0},pixel[count]={0};
    int n=0, frames=[take[@"frames"] intValue];
    for(int i=0;i<frames;i+=every) @autoreleasepool {
        NSString *file=[NSString stringWithFormat:@"%@/%@%04d.png",directory,name,i];
        NSBitmapImageRep *img=(NSBitmapImageRep *)[NSBitmapImageRep imageRepWithContentsOfFile:file];
        if(!img||img.pixelsWide!=1440||img.pixelsHigh!=900){
            NSLog(@"Missing or incorrectly sized frame %@",file);return false;
        }
        int w=(int)img.pixelsWide,h=(int)img.pixelsHigh;
        CGColorSpaceRef space=CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
        CGContextRef ctx=CGBitmapContextCreate(NULL,w,h,8,4*w,space,kCGImageAlphaNoneSkipLast|kCGBitmapByteOrder32Big);
        CGColorSpaceRelease(space);
        if(!ctx)return false;
        CGContextDrawImage(ctx,CGRectMake(0,0,w,h),img.CGImage);
        const unsigned char *data=CGBitmapContextGetData(ctx);
        n++;
        for(int j=0;j<count;j++){
            int cx=w/2+side*(j%columns-columns/2)+side/2;
            int cy=h/2+side*(j/columns-rows/2);
            double sum=0;
            for(int y=cy-side/2;y<cy+side/2;y++)
                for(int x=cx-side/2;x<cx+side/2;x++)sum+=luma(data+4*(y*w+x));
            add(&patch[j],sum/(side*side),n);
            add(&pixel[j],luma(data+4*(cy*w+cx)),n);
        }
        CGContextRelease(ctx);
    }
    if(n<20)return false;
    double large=0,fine=0;
    for(int j=0;j<count;j++){
        large+=sqrt(patch[j].m2/n)/count;
        fine+=sqrt(pixel[j].m2/n)/count;
    }
    printf("%s mean temporal SD over %d sites, %d frames: 32px patches %.3f, individual pixels %.3f\n",
        name.UTF8String,count,n,large,fine);
    // Leave room for hardware variation. The old gust crossed 2.7 in both
    // wide views. A static close view would also pass a ceiling by itself.
    return close ? large<3 && fine>2.5 && fine>large*2 : large<1.2;
}
int main(int argc,const char **argv) {
    if(argc!=3)return 2;
    @autoreleasepool {
        NSString *directory=[NSString stringWithUTF8String:argv[1]];
        NSString *path=[NSString stringWithUTF8String:argv[2]];
        NSData *data=[NSData dataWithContentsOfFile:path];
        if(!data)return 2;
        NSDictionary *script=[NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
        int every=[script[@"every"] intValue];
        if(every<1||[script[@"takes"] count]!=3)return 2;
        bool ok=true;
        for(NSDictionary *take in script[@"takes"])ok=check(directory,take,every)&&ok;
        if(!ok)fprintf(stderr,"Meadow motion check failed\n");
        return ok?0:1;
    }
}

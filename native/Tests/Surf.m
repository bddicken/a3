// The three fixed views in surf.json exercise beach, pond and cliff.
// Count pale, nearly neutral water pixels. A few isolated sun glints
// are expected even in a pool that never develops a foamy breaker.
#include "Frame.h"

static double foam(const unsigned char *data,int x0,int y0,int w,int h) {
    int n=0;
    for(int y=y0;y<y0+h;y++)for(int x=x0;x<x0+w;x++){
        const unsigned char *p=data+4*(y*width+x);
        n+=p[0]>136 && p[1]>148 && p[2]>137 && p[2]*10>p[0]*8;
    }
    return n/(double)(w*h);
}
static double sound(NSString *directory,NSString *name,double seconds) {
    // FilmSound emits a 44-byte WAVE header and interleaved signed PCM.
    NSData *file=[NSData dataWithContentsOfFile:[NSString stringWithFormat:@"%@/%@.wav",directory,name]];
    if(file.length<=44)return -1;
    const unsigned char *p=file.bytes;
    if(memcmp(p,"RIFF",4)||memcmp(p+36,"data",4))return -1;
    uint32_t rate;
    memcpy(&rate,p+24,4);
    if(!rate||fabs((file.length-44)/(4.0*rate)-seconds)>.07)return -1;
    const int16_t *samples=(const int16_t *)(p+44);
    size_t n=(file.length-44)/2;
    double total=0;
    for(size_t i=0;i<n;i++){
        double v=samples[i]/32768.0;
        if(fabs(v)>.9999)return -1;
        total+=v*v;
    }
    return sqrt(total/n);
}
int main(int argc,const char **argv) {
    if(argc!=3)return 2;
    @autoreleasepool {
        NSString *directory=[NSString stringWithUTF8String:argv[1]];
        NSDictionary *script=readTakes(argv[2]);
        int every=[script[@"every"] intValue],fps=[script[@"fps"] intValue];
        if(!script||!fps)return 2;
        double beach=0,rock=0,pond=0,still=0,peak=0,trough=1,spray=0,quiet=1;
        int arrivals=0;
        for(NSDictionary *take in script[@"takes"]){
            NSString *name=take[@"name"];
            int frames=[take[@"frames"] intValue];
            double rms=sound(directory,name,frames/(double)fps);
            bool shore=[name isEqualToString:@"beach"],cliff=[name isEqualToString:@"rock"];
            if(shore)beach=rms;
            else if(cliff)rock=rms;
            else pond=rms;
            int approaching=-1;
            for(int i=0;i<frames;i+=every)@autoreleasepool {
                CGContextRef ctx=readFrame(directory,name,i);
                if(!ctx)return 2;
                const unsigned char *data=CGBitmapContextGetData(ctx);
                if(shore){
                    // Two strips parallel to the shore. Watch a large patch
                    // of foam travel from the outer to the inner strip.
                    double outer=foam(data,448,483,843,64);
                    double inner=foam(data,448,386,843,45);
                    peak=fmax(peak,outer);trough=fmin(trough,outer);
                    if(outer>.20&&outer>inner+.11)approaching=i;
                    if(approaching>=0&&i>approaching&&i-approaching<3*fps&&inner>.20&&inner>outer+.13){
                        arrivals++;approaching=-1;
                    }
                }else if(cliff){
                    // Space above the highest waterline, against dark rock.
                    double air=foam(data,114,179,953,157);
                    spray=fmax(spray,air);quiet=fmin(quiet,air);
                }else still=fmax(still,foam(data,448,386,843,161));
                CGContextRelease(ctx);
            }
        }
        printf("Shoreward crests %d, outer foam %.2f–%.2f%%, pond peak %.2f%%, airborne spray %.3f–%.3f%%\n",
            arrivals,trough*100,peak*100,still*100,quiet*100,spray*100);
        printf("Stereo RMS beach %.5f, rock %.5f, pond %.5f\n",beach,rock,pond);
        bool ok=arrivals>0&&peak-trough>.19&&still<.05&&spray-quiet>.001&&pond>.0005&&
            beach>1.25*pond&&rock>1.25*pond;
        if(!ok)fprintf(stderr,"Surf motion or sound check failed\n");
        return ok?0:1;
    }
}

// Finds seating plans for Tall Tales: who fibs, and what each person says about the others.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
typedef unsigned long long u;typedef struct{u w[64];}B;
enum{IS,SAME,DIFF,TABLE,NB,MORE};static const char*KN[]={"is","same","diff","table","nb","more"};
typedef struct{int k,a,b;}S;
static u rs;static u rn(){rs^=rs<<13;rs^=rs>>7;rs^=rs<<17;return rs;}static int ri(int n){return(rn()>>20)%n;}
static int NBM[12];static int pc(int x){return __builtin_popcount(x);}
static int ev(S s,int m){switch(s.k){case IS:return(m>>s.a&1)==s.b;case SAME:return(m>>s.a&1)==(m>>s.b&1);case DIFF:return(m>>s.a&1)!=(m>>s.b&1);case TABLE:return pc(m>>(3*s.a)&7)==s.b;case NB:return pc(m&NBM[s.a])==s.b;default:return pc(m>>(3*s.a)&7)>pc(m>>(3*s.b)&7);}}
static B FIB[12],CNT;static S st[600];static B bt[600];static int ns;
static int close_(const B*c,int start,double*open){B s=CNT;int kn=0,steps=0,op=0;
 for(int i=0;i<12;i++)if(start>>i&1){kn|=1<<i;for(int j=0;j<64;j++)s.w[j]&=c[i].w[j];}
 while(kn!=4095){int f=-1,n=0;for(int i=0;i<12;i++)if(!(kn>>i&1)){u a=0,b=0;for(int j=0;j<64;j++){a|=s.w[j]&FIB[i].w[j];b|=s.w[j]&~FIB[i].w[j];}if(!a||!b){n++;if(f<0)f=i;}}
  if(f<0)break;steps++;op+=n;kn|=1<<f;for(int j=0;j<64;j++)s.w[j]&=c[f].w[j];}
 *open+=steps?(double)op/steps:1;return pc(kn);}
int main(int c,char**v){int lv=atoi(v[1]);double secs=atof(v[2]);rs=atoi(v[3])*7919+104729;for(int i=0;i<20;i++)rn();
 static const int NF[]={5,5,6,6},CAP[]={4,3,2,1},NEED[]={2,2,4,4};static const double W[4][6]={{3,1,1,8,8,4},{2,2,2,8,9,6},{1,3,3,6,9,7},{.6,3.5,3.5,5,9,8}};
 int nf=NF[lv],need=NEED[lv];
 for(int i=0;i<12;i++)for(int j=0;j<12;j++)if((abs(i-j)==3)||(abs(i-j)==1&&i/3==j/3))NBM[i]|=1<<j;
 for(int m=0;m<4096;m++){if(pc(m)==nf)CNT.w[m>>6]|=1ull<<(m&63);for(int i=0;i<12;i++)if(m>>i&1)FIB[i].w[m>>6]|=1ull<<(m&63);}
 for(int a=0;a<12;a++){for(int b=0;b<2;b++)st[ns++]=(S){IS,a,b};for(int b=a+1;b<12;b++){st[ns++]=(S){SAME,a,b};st[ns++]=(S){DIFF,a,b};}int d=pc(NBM[a]);for(int k=0;k<=d;k++)if(k<d||d<3)st[ns++]=(S){NB,a,k};}
 for(int a=0;a<4;a++){for(int k=0;k<3;k++)st[ns++]=(S){TABLE,a,k};for(int b=0;b<4;b++)if(b!=a)st[ns++]=(S){MORE,a,b};}
 for(int i=0;i<ns;i++)for(int m=0;m<4096;m++)if(ev(st[i],m))bt[i].w[m>>6]|=1ull<<(m&63);
 int all[800],na=0;for(int m=0;m<4096;m++)if(pc(m)==need)all[na++]=m;
 time_t t0=time(0);
 while(difftime(time(0),t0)<secs){int L=0;while(pc(L)<nf)L|=1<<ri(12);int bad=0;for(int t=0;t<4;t++)if((L>>(3*t)&7)==7)bad=1;if(bad)continue;
  static int op[12][6][300];int no[12][6];memset(no,0,sizeof no);
  for(int i=0;i<12;i++)for(int k=0;k<ns;k++){S s=st[k];if(s.k==IS&&s.a==i)continue;if((s.k==SAME||s.k==DIFF)&&(s.a==i||s.b==i))continue;if(s.k==NB&&s.a!=i)continue;if(ev(s,L)==(L>>i&1))continue;op[i][s.k][no[i][s.k]++]=k;}
  int T[12],U[12];
  #define PICK(i) ({double z=0;for(int q=0;q<6;q++)if(no[i][q])z+=W[lv][q];double x=(rn()%1000000)/1e6*z;int q=0;for(;q<6;q++)if(no[i][q]){x-=W[lv][q];if(x<=0)break;}while(q>5||!no[i][q])q=(q+5)%6;op[i][q][ri(no[i][q])];})
  for(int i=0;i<12;i++)T[i]=PICK(i);
  int cur=1<<30;double o=0;
  for(int it=0;it<4000;it++){memcpy(U,T,sizeof T);if(it){int n=1+(ri(3)==0);while(n--){int i=ri(12);U[i]=PICK(i);}}
   int co=0,d=0;for(int i=0;i<12;i++){d+=st[U[i]].k==IS;for(int j=0;j<i;j++)if(U[i]==U[j])co+=200;}if(d>CAP[lv])co+=60*(d-CAP[lv]);
   B cs[12];for(int i=0;i<12;i++)for(int j=0;j<64;j++)cs[i].w[j]=(L>>i&1)?FIB[i].w[j]&~bt[U[i]].w[j]:~FIB[i].w[j]&bt[U[i]].w[j];
   o=0;for(int k=0;k<na&&co<=cur;k++)co+=12-close_(cs,all[k],&o);
   if(co<=cur){cur=co;memcpy(T,U,sizeof T);if(!cur)break;}}
  if(!cur){printf("{\"lv\":%d,\"need\":%d,\"open\":%.2f,\"fib\":[",lv,need,o/na);for(int i=0;i<12;i++)printf("%s%d",i?",":"",L>>i&1);printf("],\"say\":[");for(int i=0;i<12;i++){S s=st[T[i]];printf("%s[\"%s\",%d,%d]",i?",":"",KN[s.k],s.a,s.b);}printf("]}\n");fflush(stdout);}
 }}

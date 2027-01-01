// Outlines shared by the navigation and the downloadable canvas poster.
// The dot inside the A repeats the motif in mark.svg.
const initials=`M0.1 19 6.71 2.05Q7.12 0.94 8.22 0.94H12.26L19.34 19H14.62L9.75 5.96 4.65 19Z
  M7.46 16.75a2.26 2.26 0 1 0 4.52 0a2.26 2.26 0 1 0 -4.52 0Z
  M20.75 1H25V19H20.75Z`;
const news=`M28 19V1H32.07L40.13 11.96V1H44.25V19H40.43L32.12 7.73V19Z
  M47 1H61L59.57 4.67H47ZM47 8.11H59.57L58.21 11.72H51.13V15.32H60.71V19H47Z
  M62 1H66.4L69.37 12.54 72.68 0.96H76.39L79.7 12.54 82.7 1H87.01L81.81 19.1H77.81L74.43 7.94 71.02 19.1H67.07Z
  M101.46 3.04C99.55 1.48 97.27 0.69 94.51 0.69 90.24 0.69 87.52 2.88 87.52 6.26V6.31
  C87.52 9.76 89.88 10.99 93.94 11.93 96.78 12.58 97.71 12.98 97.71 14.07V14.12
  C97.71 15.14 96.68 15.8 94.96 15.8 92.69 15.8 90.87 14.94 89.26 13.54L86.87 16.35
  C89.07 18.34 91.91 19.31 94.86 19.31 99.14 19.31 101.99 17.17 101.99 13.64V13.59
  C101.99 10.38 99.95 8.96 95.82 7.99 92.81 7.3 91.82 6.95 91.82 5.8V5.75
  C91.82 4.88 92.66 4.2 94.27 4.2 95.99 4.2 97.62 4.88 99.3 6.04Z`;

const blue='#4167e9', ink='#19253c';
export const wordmark=`<svg xmlns="http://www.w3.org/2000/svg" class="wordmark" width="103" height="20" viewBox="0 0 103 20" role="img" aria-label="AINEWS">
  <path class="initials" fill="${blue}" d="${initials}"/>
  <path class="news" fill="${ink}" d="${news}"/>
</svg>`;

export function drawWordmark(ctx,x,y,scale) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(scale,scale);
  ctx.fillStyle=blue;
  ctx.fill(new Path2D(initials));
  ctx.fillStyle=ink;
  ctx.fill(new Path2D(news));
  ctx.restore();
}

// The same silhouette as mark.svg, without a network round trip during export.
export function drawBrand(ctx,x,y,size) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(size/36,size/36);
  ctx.beginPath();
  ctx.roundRect(0,0,36,36,11);
  ctx.fillStyle=blue;
  ctx.fill();
  ctx.fillStyle='#b8cdff';
  ctx.fill(new Path2D('M16 7h5l9 21h-6L16 7Z'));
  ctx.fillStyle='white';
  ctx.fill(new Path2D('m6 28 9-20a2 2 0 0 1 1.82-1.2H21L12 28Z'));
  ctx.beginPath();
  ctx.arc(18.7,25.3,2.7,0,Math.PI*2);
  ctx.fill();
  ctx.restore();
  drawWordmark(ctx,x+size*1.3,y+size*.22,size*.028);
}

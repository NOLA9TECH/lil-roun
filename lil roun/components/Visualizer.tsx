import React, { useEffect, useRef } from 'react';
import { AudioVisualizerProps } from '../types';

export const Visualizer: React.FC<AudioVisualizerProps> = ({ 
  isPlaying, 
  volume, 
  accentColor = '#60A5FA',
  mode = 'smile'
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);
  
  // State for animations
  const stateRef = useRef({
    angle: 0,
    blink: { isBlinking: false, lastBlinkTime: 0, nextBlinkInterval: 3000 },
    smoothVol: 0 // Smooth out volume for fluid animation
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      const width = canvas.width;
      const height = canvas.height;
      const centerX = width / 2;
      const centerY = height / 2;
      const state = stateRef.current;

      // 1. Smooth Volume Interpolation
      const targetVol = isPlaying ? volume : 0;
      state.smoothVol += (targetVol - state.smoothVol) * 0.15; // Slightly smoother
      const vol = state.smoothVol;

      // Clear
      ctx.clearRect(0, 0, width, height);

      // 2. Update Time
      state.angle += 0.04;

      // 3. Blink Logic
      const now = Date.now();
      if (!state.blink.isBlinking && now - state.blink.lastBlinkTime > state.blink.nextBlinkInterval) {
        state.blink.isBlinking = true;
        state.blink.lastBlinkTime = now;
      } else if (state.blink.isBlinking && now - state.blink.lastBlinkTime > 150) {
        state.blink.isBlinking = false;
        state.blink.lastBlinkTime = now;
        state.blink.nextBlinkInterval = Math.random() * 3000 + 1000;
      }

      // 4. Global "Pop" Physics
      // Breath = idle float, Pop = speaking pulse
      const breath = Math.sin(state.angle * 0.8) * 3; 
      const pop = 1 + (vol * 0.2); // Reduced pop slightly for more stability
      const bounceY = breath - (vol * 10); 

      ctx.save();
      ctx.translate(centerX, centerY + bounceY);
      ctx.scale(pop, pop);

      // 5. Global Styling (Glow)
      ctx.shadowBlur = 20 + (vol * 20); 
      ctx.shadowColor = accentColor;

      // --- Helper Functions ---

      // Improved 3D Organic Sphere Renderer
      const drawOrganicBody = (r: number) => {
          // 1. Base Gradient (Simulate curvature and soft lighting)
          // Gradient from top-left (light) to bottom-right (shadow)
          const bodyGrad = ctx.createRadialGradient(-r*0.4, -r*0.4, r*0.1, 0, 0, r);
          bodyGrad.addColorStop(0, accentColor); // Lightest part
          // Overlay for shadow side
          bodyGrad.addColorStop(1, accentColor);
          
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fillStyle = bodyGrad;
          ctx.fill();

          // 2. Core Shadow (Bottom Right) - Adds volume
          const shadowGrad = ctx.createRadialGradient(r*0.5, r*0.5, 0, 0, 0, r*1.3);
          shadowGrad.addColorStop(0, 'rgba(0,0,0,0)');
          shadowGrad.addColorStop(0.6, 'rgba(0,0,0,0.1)'); 
          shadowGrad.addColorStop(1, 'rgba(0,0,0,0.4)');
          ctx.fillStyle = shadowGrad;
          ctx.fill();

          // 3. Top Light (Soft Area Light)
          const lightGrad = ctx.createRadialGradient(-r*0.3, -r*0.3, 0, -r*0.2, -r*0.2, r);
          lightGrad.addColorStop(0, 'rgba(255,255,255,0.3)');
          lightGrad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = lightGrad;
          ctx.fill();
          
          // 4. Specular Highlight (Glossy/Organic look) - "Softbox" shape
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(-r*0.35, -r*0.4, r*0.25, r*0.18, Math.PI*0.1, 0, Math.PI*2);
          const specGrad = ctx.createLinearGradient(-r*0.5, -r*0.6, -r*0.1, -r*0.2);
          specGrad.addColorStop(0, 'rgba(255,255,255,0.8)');
          specGrad.addColorStop(1, 'rgba(255,255,255,0.1)');
          ctx.fillStyle = specGrad;
          ctx.fill();
          ctx.restore();

          // 5. Rim Light (Backlight reflection) - Subtle edge definition
          const rimGrad = ctx.createRadialGradient(0, r*0.8, 0, 0, 0, r);
          rimGrad.addColorStop(0.9, 'rgba(255,255,255,0)');
          rimGrad.addColorStop(0.98, 'rgba(255,255,255,0.3)');
          rimGrad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = rimGrad;
          ctx.beginPath(); ctx.arc(0,0,r,0,Math.PI*2); ctx.fill();
      };

      const drawEye = (x: number, y: number, size: number) => {
          // Drop shadow for eyes to make them sit "in" the face
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.2)';
          ctx.shadowBlur = 2;
          ctx.shadowOffsetX = 1;
          ctx.shadowOffsetY = 2;

          if (state.blink.isBlinking) {
              ctx.lineWidth = 4;
              ctx.lineCap = 'round';
              ctx.strokeStyle = 'rgba(0,0,0,0.85)';
              ctx.beginPath();
              // Slightly curved closed eye
              ctx.moveTo(x - size, y + size*0.2);
              ctx.quadraticCurveTo(x, y + size*0.5, x + size, y + size*0.2);
              ctx.stroke();
          } else {
              // Main Eye
              ctx.fillStyle = 'rgba(0,0,0,0.9)';
              ctx.beginPath();
              ctx.ellipse(x, y, size, size * 1.3, 0, 0, Math.PI * 2);
              ctx.fill();

              // Remove shadow for glints
              ctx.shadowColor = 'transparent';
              
              // Glint 1 (Large)
              ctx.fillStyle = 'rgba(255,255,255,0.95)';
              ctx.beginPath();
              ctx.arc(x + size*0.3, y - size*0.4, size*0.35, 0, Math.PI*2);
              ctx.fill();
              
              // Glint 2 (Small)
              ctx.fillStyle = 'rgba(255,255,255,0.7)';
              ctx.beginPath();
              ctx.arc(x - size*0.2, y + size*0.5, size*0.15, 0, Math.PI*2);
              ctx.fill();
          }
          ctx.restore();
      };

      const drawMouth = (y: number, w: number, openness: number) => {
          ctx.save();
          // Shadow for depth
          ctx.shadowColor = 'rgba(0,0,0,0.2)';
          ctx.shadowBlur = 2;
          ctx.shadowOffsetY = 2;

          ctx.beginPath();
          if (openness > 0.05) {
              // Open Mouth (Speaking)
              const h = openness * 45; // Slightly reduced max height
              // Organic mouth shape (squircle-ish)
              ctx.moveTo(-w/2, y);
              ctx.quadraticCurveTo(0, y - 4, w/2, y); // Upper lip curve
              ctx.quadraticCurveTo(w/2 - 2, y + h, 0, y + h); // Bottom curve
              ctx.quadraticCurveTo(-w/2 + 2, y + h, -w/2, y); 
              ctx.fillStyle = 'rgba(20,20,20,0.9)';
              ctx.fill();
              
              // Tongue
              ctx.shadowColor = 'transparent'; // No shadow inside mouth
              ctx.save();
              ctx.clip();
              ctx.fillStyle = '#FF6B6B'; // Warmer tongue color
              ctx.beginPath();
              ctx.arc(0, y+h+8, w/2.2, 0, Math.PI*2);
              ctx.fill();
              ctx.restore();
          } else {
              // Closed Smile
              ctx.lineWidth = 4;
              ctx.lineCap = 'round';
              ctx.strokeStyle = 'rgba(0,0,0,0.85)';
              ctx.beginPath();
              ctx.arc(0, y, w/2, 0.15 * Math.PI, 0.85 * Math.PI);
              ctx.stroke();
              
              // Dimples
              ctx.fillStyle = 'rgba(0,0,0,0.15)';
              ctx.beginPath();
              ctx.arc(-w/2 - 4, y - 2, 3, 0, Math.PI*2);
              ctx.arc(w/2 + 4, y - 2, 3, 0, Math.PI*2);
              ctx.fill();
          }
          ctx.restore();
      };

      const drawFaceFeatures = (yOff: number, scale: number = 1) => {
          ctx.save();
          drawEye(-28 * scale, -12 * scale + yOff, 9 * scale);
          drawEye(28 * scale, -12 * scale + yOff, 9 * scale);
          drawMouth(22 * scale + yOff, 45 * scale, vol);
          
          // Cheeks (Blush) - Organic touch
          if (mode === 'smile' || mode === 'pet' || mode === 'cloud') {
              ctx.globalCompositeOperation = 'source-over';
              const blushGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, 15 * scale);
              blushGrad.addColorStop(0, 'rgba(255,100,100,0.15)');
              blushGrad.addColorStop(1, 'rgba(255,100,100,0)');
              
              ctx.fillStyle = blushGrad;
              // Left Cheek
              ctx.save();
              ctx.translate(-45 * scale, 5 * scale + yOff);
              ctx.beginPath(); ctx.arc(0,0,15*scale,0,Math.PI*2); ctx.fill();
              ctx.restore();
              // Right Cheek
              ctx.save();
              ctx.translate(45 * scale, 5 * scale + yOff);
              ctx.beginPath(); ctx.arc(0,0,15*scale,0,Math.PI*2); ctx.fill();
              ctx.restore();
          }
          ctx.restore();
      };

      // --- RENDERING MODES ---

      switch (mode) {
        case 'smile': {
          drawOrganicBody(90);
          drawFaceFeatures(-5);
          break;
        }

        case 'pet': {
           // Ears (Behind Head)
           const earTwitch = Math.sin(state.angle * 2) * (vol * 5);
           
           const drawEar = (side: 'left' | 'right') => {
               ctx.save();
               const isLeft = side === 'left';
               const xPos = isLeft ? -50 : 50;
               const rot = isLeft ? -20 + earTwitch : 20 - earTwitch;
               
               ctx.translate(xPos, -60);
               ctx.rotate(rot * Math.PI / 180);
               
               // Ear Base
               ctx.beginPath();
               if (isLeft) {
                    ctx.moveTo(0,0);
                    ctx.quadraticCurveTo(-35, -55, -65, 0); 
                    ctx.quadraticCurveTo(-35, 25, 0, 0);
               } else {
                    ctx.moveTo(0,0);
                    ctx.quadraticCurveTo(35, -55, 65, 0); 
                    ctx.quadraticCurveTo(35, 25, 0, 0);
               }
               
               // Gradient for ear
               const earGrad = ctx.createLinearGradient(0, -50, 0, 20);
               earGrad.addColorStop(0, accentColor);
               earGrad.addColorStop(1, 'rgba(0,0,0,0.2)'); // Darken bottom
               ctx.fillStyle = earGrad;
               ctx.fill();

               // Inner ear
               ctx.fillStyle = 'rgba(0,0,0,0.2)';
               ctx.beginPath();
               if (isLeft) {
                 ctx.moveTo(-5,-5); ctx.quadraticCurveTo(-28, -45, -50, -5); 
               } else {
                 ctx.moveTo(5,-5); ctx.quadraticCurveTo(28, -45, 50, -5); 
               }
               ctx.fill();
               
               ctx.restore();
           };
           
           drawEar('left');
           drawEar('right');

           // Head
           drawOrganicBody(85);

           // Snout (Pop out effect)
           ctx.save();
           ctx.translate(0, 15);
           
           // Snout Gradient
           const snoutGrad = ctx.createRadialGradient(0, -5, 0, 0, 0, 45);
           snoutGrad.addColorStop(0, 'rgba(255,255,255,0.25)');
           snoutGrad.addColorStop(0.8, 'rgba(255,255,255,0.05)');
           snoutGrad.addColorStop(1, 'rgba(255,255,255,0)');
           ctx.fillStyle = snoutGrad;
           ctx.beginPath();
           ctx.ellipse(0, 0, 48, 34, 0, 0, Math.PI*2);
           ctx.fill();

           // Cute Nose
           ctx.fillStyle = 'rgba(30,30,30,0.9)';
           ctx.beginPath();
           // Soft rounded triangle nose
           ctx.moveTo(-12, -8);
           ctx.quadraticCurveTo(0, -12, 12, -8);
           ctx.quadraticCurveTo(0, 14, -12, -8);
           ctx.fill();
           // Nose Shine
           ctx.fillStyle = 'rgba(255,255,255,0.5)';
           ctx.beginPath(); ctx.arc(-4, -9, 3, 0, Math.PI*2); ctx.fill();

           // Whiskers
           ctx.strokeStyle = 'rgba(0,0,0,0.2)';
           ctx.lineWidth = 2;
           const wMove = vol * 12;
           ctx.beginPath();
           ctx.moveTo(-28, 5); ctx.lineTo(-65 - wMove, -2);
           ctx.moveTo(-28, 14); ctx.lineTo(-65 - wMove, 16);
           ctx.moveTo(28, 5); ctx.lineTo(65 + wMove, -2);
           ctx.moveTo(28, 14); ctx.lineTo(65 + wMove, 16);
           ctx.stroke();
           ctx.restore();

           // Face (Adjusted position for Pet)
           drawFaceFeatures(-8);
           break;
        }

        case 'bot': {
           const s = 140;
           ctx.lineWidth = 6;
           ctx.fillStyle = 'rgba(0,0,0,0.4)'; // Darker screen
           ctx.fillRect(-s/2, -s/2, s, s);
           ctx.strokeStyle = accentColor;
           ctx.strokeRect(-s/2, -s/2, s, s);
           
           // Scanlines
           ctx.save();
           ctx.clip();
           ctx.fillStyle = 'rgba(255,255,255,0.1)';
           for(let i=-s/2; i<s/2; i+=4) {
               ctx.fillRect(-s/2, i + (state.angle*10)%8, s, 1);
           }
           ctx.restore();

           // Digital Face
           ctx.fillStyle = accentColor;
           ctx.shadowBlur = 20; 
           const eyeH = state.blink.isBlinking ? 4 : (20 + vol * 10);
           ctx.fillRect(-45, -20 - eyeH/2, 30, eyeH);
           ctx.fillRect(15, -20 - eyeH/2, 30, eyeH);
           
           ctx.beginPath();
           ctx.moveTo(-40, 40);
           for(let i=0; i<=80; i+=5) {
               ctx.lineTo(-40+i, 40 + Math.sin(i*0.5 + state.angle*10) * (vol*25));
           }
           ctx.stroke();
           break;
        }

        case 'sun': {
           ctx.save();
           ctx.rotate(state.angle * 0.2);
           const rays = 12;
           for(let i=0; i<rays; i++) {
               const a = (i/rays)*Math.PI*2;
               const len = 90 + (Math.sin(state.angle*4 + i)*5) + (vol * 40);
               ctx.beginPath();
               ctx.moveTo(Math.cos(a)*60, Math.sin(a)*60);
               ctx.lineTo(Math.cos(a)*len, Math.sin(a)*len);
               ctx.lineWidth = 6;
               ctx.strokeStyle = accentColor;
               ctx.lineCap = 'round';
               ctx.stroke();
           }
           ctx.restore();
           
           drawOrganicBody(55); 
           drawFaceFeatures(0, 0.7);
           break;
        }

        case 'heart': {
           const beat = 1 + Math.sin(state.angle * 3) * 0.05;
           ctx.scale(beat, beat);
           
           ctx.beginPath();
           ctx.moveTo(0, 30);
           ctx.bezierCurveTo(0, 25, -55, -20, -25, -50);
           ctx.bezierCurveTo(-10, -65, 0, -40, 0, -25);
           ctx.bezierCurveTo(0, -40, 10, -65, 25, -50);
           ctx.bezierCurveTo(55, -20, 0, 25, 0, 30);
           
           // Organic gradient for heart
           const heartGrad = ctx.createLinearGradient(-30, -50, 30, 50);
           heartGrad.addColorStop(0, accentColor);
           heartGrad.addColorStop(1, 'rgba(0,0,0,0.3)'); // Darker bottom
           ctx.fillStyle = heartGrad;
           ctx.fill();
           
           // Shine
           ctx.beginPath();
           ctx.ellipse(-15, -35, 10, 5, -0.5, 0, Math.PI*2);
           ctx.fillStyle = 'rgba(255,255,255,0.4)';
           ctx.fill();

           drawFaceFeatures(-5, 0.8);
           break;
        }

        case 'ghost': {
           const wave = Math.sin(state.angle*2)*10;
           ctx.beginPath();
           ctx.moveTo(-60, 60);
           ctx.bezierCurveTo(-60, -80, 60, -80, 60, 60);
           for(let i=60; i>=-60; i-=20) {
               ctx.lineTo(i-10, 60 + ((i/20)%2===0 ? 10 : -5));
           }
           ctx.fillStyle = accentColor;
           ctx.fill();
           
           // Ghost Glow
           ctx.shadowBlur = 40;
           
           ctx.globalCompositeOperation = 'destination-out';
           drawEye(-20, -20, 8);
           drawEye(20, -20, 8);
           ctx.beginPath(); ctx.arc(0, 10, 10+(vol*20), 0, Math.PI*2); ctx.fill();
           ctx.globalCompositeOperation = 'source-over';
           break;
        }
        
        case 'cloud': {
           drawOrganicBody(60); 
           const drawPuff = (x:number, y:number, r:number) => {
               ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); 
               // Puff gradient
               const pg = ctx.createRadialGradient(x,y,0,x,y,r);
               pg.addColorStop(0, accentColor);
               pg.addColorStop(1, accentColor);
               ctx.fillStyle=pg; 
               ctx.fill();
           }
           drawPuff(-50, 10, 40);
           drawPuff(50, 10, 40);
           drawPuff(-30, -40, 35);
           drawPuff(30, -40, 35);
           ctx.beginPath(); ctx.arc(0,0,60,0,Math.PI*2); ctx.fillStyle=accentColor; ctx.fill();
           drawFaceFeatures(0, 0.8);
           break;
        }

        case 'star': {
            ctx.save();
            ctx.rotate(state.angle * 0.1);
            const rOuter = 90;
            const rInner = 45; 
            ctx.beginPath();
            for(let i=0; i<10; i++){
                const r = (i%2 === 0) ? rOuter : rInner;
                const a = (i / 10) * Math.PI * 2;
                ctx.lineTo(Math.cos(a)*r, Math.sin(a)*r);
            }
            ctx.closePath();
            ctx.fillStyle = accentColor;
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.fill();
            ctx.restore();
            drawFaceFeatures(0, 0.6);
            break;
        }

        case 'flower': {
            const petals = 6;
            ctx.save();
            ctx.rotate(state.angle * 0.2);
            for(let i=0; i<petals; i++) {
                const a = (i/petals) * Math.PI * 2;
                const x = Math.cos(a) * 60;
                const y = Math.sin(a) * 60;
                ctx.beginPath();
                ctx.arc(x, y, 40, 0, Math.PI*2);
                ctx.fillStyle = accentColor;
                ctx.fill();
                const grad = ctx.createRadialGradient(x,y,0,x,y,40);
                grad.addColorStop(0, 'rgba(255,255,255,0.3)');
                grad.addColorStop(1, 'rgba(0,0,0,0.1)');
                ctx.fillStyle = grad;
                ctx.fill();
            }
            ctx.restore();
            ctx.beginPath(); ctx.arc(0,0,45,0,Math.PI*2); 
            ctx.fillStyle = '#FFFFFF'; 
            ctx.fill();
            ctx.fillStyle = accentColor; 
            drawFaceFeatures(0, 0.7);
            break;
        }

        case 'musical': {
            const notes = [-1, 0, 1];
            notes.forEach((n, i) => {
                const offset = i * 2;
                const jump = Math.sin(state.angle * 3 + offset) * (20 + vol*50);
                const x = n * 50;
                const y = jump;
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(jump * 0.01);
                ctx.fillStyle = accentColor;
                ctx.beginPath();
                ctx.ellipse(-5, 10, 10, 8, -0.2, 0, Math.PI*2);
                ctx.fill();
                ctx.fillRect(0, -20, 4, 30);
                ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(15, -25); ctx.lineTo(15, -10); ctx.lineTo(4, -5); ctx.fill();
                ctx.restore();
            });
            break;
        }

        default:
          drawOrganicBody(80);
          drawFaceFeatures(0);
      }

      ctx.restore();
      animationRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [isPlaying, volume, accentColor, mode]);

  return (
    <canvas 
      ref={canvasRef} 
      width={400} 
      height={400} 
      className="w-full h-full absolute inset-0 pointer-events-none"
    />
  );
};
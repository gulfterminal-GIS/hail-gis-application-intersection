/**
 * LoadingProgress - Manages application loading progress indicator
 * Shows progress while app initializes and layers load
 */

export class LoadingProgress {
  constructor() {
    this.progressElement = document.getElementById('appLoadingProgress');
    this.progressBar = document.getElementById('loadingProgressBar');
    this.loadingText = document.getElementById('loadingText');
    this.loadingPercentage = document.getElementById('loadingPercentage');
    this.currentProgress = 0;
    this.targetProgress = 0;
    this.totalSteps = 0;
    this.completedSteps = 0;
    this.animationFrame = null;
  }

  /**
   * Initialize loading progress with total steps
   */
  initialize(totalSteps = 100) {
    this.totalSteps = totalSteps;
    this.completedSteps = 0;
    this.currentProgress = 0;
    this.targetProgress = 0;
    this.updateProgress(0, 'جاري التهيئة...');
  }

  /**
   * Smoothly animate progress to target
   */
  animateToTarget() {
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
    }

    const animate = () => {
      const diff = this.targetProgress - this.currentProgress;
      
      if (Math.abs(diff) < 0.1) {
        this.currentProgress = this.targetProgress;
      } else {
        // Smooth easing
        this.currentProgress += diff * 0.1;
      }

      if (this.progressBar) {
        this.progressBar.style.width = `${this.currentProgress}%`;
      }

      if (this.loadingPercentage) {
        this.loadingPercentage.textContent = `${Math.round(this.currentProgress)}%`;
      }

      if (Math.abs(diff) >= 0.1) {
        this.animationFrame = requestAnimationFrame(animate);
      }
    };

    this.animationFrame = requestAnimationFrame(animate);
  }

  /**
   * Update progress
   */
  updateProgress(percentage, text = null) {
    this.targetProgress = Math.min(100, Math.max(0, percentage));
    this.animateToTarget();
    
    if (text && this.loadingText) {
      this.loadingText.textContent = text;
    }
  }

  /**
   * Increment progress by step
   */
  incrementStep(text = null) {
    this.completedSteps++;
    const percentage = (this.completedSteps / this.totalSteps) * 100;
    this.updateProgress(percentage, text);
  }

  /**
   * Set progress to specific step
   */
  setStep(step, text = null) {
    this.completedSteps = step;
    const percentage = (this.completedSteps / this.totalSteps) * 100;
    this.updateProgress(percentage, text);
  }

  /**
   * Complete loading and hide progress
   */
  complete() {
    this.updateProgress(100, 'اكتمل التحميل');
    
    // Wait a moment to show 100%, then fade out
    setTimeout(() => {
      if (this.progressElement) {
        this.progressElement.classList.add('hidden');
        
        // Remove from DOM after transition
        setTimeout(() => {
          if (this.progressElement && this.progressElement.parentNode) {
            this.progressElement.parentNode.removeChild(this.progressElement);
          }
          
          // Clean up animation frame
          if (this.animationFrame) {
            cancelAnimationFrame(this.animationFrame);
          }
        }, 500);
      }
    }, 800);
  }

  /**
   * Show error state
   */
  showError(message = 'حدث خطأ أثناء التحميل') {
    if (this.loadingText) {
      this.loadingText.textContent = message;
      this.loadingText.style.color = '#F44336';
    }
    
    if (this.progressBar) {
      this.progressBar.style.background = 'linear-gradient(90deg, #F44336, #E53935)';
      this.progressBar.style.animation = 'none';
    }
    
    // Change icon to error
    const icon = this.progressElement?.querySelector('h2 i');
    if (icon) {
      icon.className = 'fas fa-exclamation-triangle';
      icon.style.color = '#F44336';
      icon.style.animation = 'none';
    }
  }
}

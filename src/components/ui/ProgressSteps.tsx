import { motion } from 'framer-motion';
import { cn } from '../../lib/utils';

interface ProgressStepsProps {
  currentStep: number;
  totalSteps: number;
  labels?: string[];
  className?: string;
}

export function ProgressSteps({ currentStep, totalSteps, labels, className }: ProgressStepsProps) {
  return (
    <div className={cn('w-full', className)}>
      {/* Progress bar */}
      <div className="progress-bar mb-3">
        <motion.div
          className="progress-fill"
          initial={{ width: 0 }}
          animate={{ width: `${((currentStep) / totalSteps) * 100}%` }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        />
      </div>
      
      {/* Step indicator */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-gray-400">
          Step {currentStep} of {totalSteps}
        </span>
        {labels && labels[currentStep - 1] && (
          <span className="text-xs font-semibold text-brand">
            {labels[currentStep - 1]}
          </span>
        )}
      </div>
    </div>
  );
}

interface StepDotsProps {
  currentStep: number;
  totalSteps: number;
  className?: string;
}

export function StepDots({ currentStep, totalSteps, className }: StepDotsProps) {
  return (
    <div className={cn('flex items-center gap-2 justify-center', className)}>
      {Array.from({ length: totalSteps }).map((_, i) => (
        <motion.div
          key={i}
          animate={{
            width: i === currentStep - 1 ? 24 : 8,
            backgroundColor: i < currentStep ? '#38BDF8' : '#E0F2FE',
          }}
          transition={{ duration: 0.3 }}
          className="h-2 rounded-full"
        />
      ))}
    </div>
  );
}


import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { IAiReview, ReviewVerdict } from '../../../shared/interface/signals.interface';

const VERDICT_TEXT: Record<ReviewVerdict, string> = {
  TAKE: 'Take: the evidence supports this trade now',
  WAIT: 'Wait: valid idea, but needs confirmation or a better entry',
  SKIP: 'Skip: the evidence argues against this trade',
  PENDING: 'Waiting for the AI',
};

/** Shows the AI (or rule) validation of a signal, or a button to run it. */
@Component({
  selector: 'app-ai-review',
  standalone: true,
  imports: [CommonModule, ButtonModule, TagModule, TooltipModule],
  templateUrl: './ai-review.component.html',
  styleUrl: './ai-review.component.css',
})
export class AiReviewComponent {
  @Input() review?: IAiReview;
  @Input() loading = false;
  @Input() canRun = true;
  @Output() run = new EventEmitter<boolean>(); // true = force a fresh review

  showDetails = false;
  verdictText = VERDICT_TEXT;

  severity(v: ReviewVerdict): 'success' | 'warning' | 'danger' | 'secondary' {
    if (v === 'PENDING') return 'secondary';
    return v === 'TAKE' ? 'success' : v === 'WAIT' ? 'warning' : 'danger';
  }

  icon(status: string): string {
    return status === 'pass' ? 'pi-check-circle ok' : status === 'warn' ? 'pi-exclamation-triangle warn' : 'pi-times-circle no';
  }

  get flagged() {
    return (this.review?.checks || []).filter((c) => c.status !== 'pass');
  }

  get passed() {
    return (this.review?.checks || []).filter((c) => c.status === 'pass');
  }
}

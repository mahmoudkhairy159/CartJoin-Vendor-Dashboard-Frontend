import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { OrderStatus } from '@domain/enums/order-status';
import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { fieldError } from '@shared/forms/form-errors';

export interface UpdateOrderStatusDialogData {
  orderNumber: string;
  /** Only the moves this vendor admin may legally make, resolved by the page. */
  transitions: readonly OrderStatus[];
  labels: Readonly<Record<string, string>>;
}

export interface UpdateOrderStatusDialogResult {
  status: OrderStatus;
  comment: string | null;
}

/**
 * The status-change control, lifted out of the page body so the detail screen
 * can be a header + tabs composition like every other detail screen here.
 *
 * It only **collects** the move: the page owns `PUT orders/{id}/status`, the
 * success toast and the 422 "the order moved underneath you" reload, because
 * only the page can re-read the record afterwards. The dialog is itself the
 * confirmation step — picking a target and pressing the submit button inside a
 * modal is the acknowledgement a second confirm dialog used to ask for.
 *
 * The offered targets are passed in rather than derived here, so the single
 * source of truth stays `ORDER_TRANSITIONS` ∩ the vendor's permissions, as
 * computed by the page.
 */
@Component({
  selector: 'app-update-order-status-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    BidiTranslateComponent,
    MatButtonModule,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatFormFieldModule,
    MatSelectModule,
  ],
  templateUrl: './update-status-dialog.component.html',
})
export class UpdateOrderStatusDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialogRef =
    inject<MatDialogRef<UpdateOrderStatusDialogComponent, UpdateOrderStatusDialogResult | null>>(
      MatDialogRef,
    );

  readonly data = inject<UpdateOrderStatusDialogData>(MAT_DIALOG_DATA);

  readonly form = this.fb.group({
    target: this.fb.control<OrderStatus | ''>('', Validators.required),
    comment: ['', Validators.maxLength(500)],
  });

  statusText(status: OrderStatus): string {
    return this.data.labels[status] ?? status;
  }

  targetError(): string | null {
    return fieldError(this.form.controls.target);
  }

  commentError(): string | null {
    return fieldError(this.form.controls.comment, {
      maxlength: 'orders.transitions.commentTooLong',
    });
  }

  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }

    const { target, comment } = this.form.getRawValue();
    if (!target) {
      return;
    }

    this.dialogRef.close({ status: target, comment: comment.trim() || null });
  }

  close(): void {
    this.dialogRef.close(null);
  }
}

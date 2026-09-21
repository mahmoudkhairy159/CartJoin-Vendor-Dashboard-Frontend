import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { OrderStatus } from '@domain/enums/order-status';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import {
  UpdateOrderStatusDialogComponent,
  UpdateOrderStatusDialogData,
} from './update-status-dialog.component';

describe('UpdateOrderStatusDialogComponent', () => {
  const dialogRef = { close: vi.fn() };

  const data: UpdateOrderStatusDialogData = {
    orderNumber: 'ORD-7',
    transitions: [OrderStatus.SHIPPED],
    labels: { [OrderStatus.SHIPPED]: 'Shipped' },
  };

  const build = async () => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [UpdateOrderStatusDialogComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: MatDialogRef, useValue: dialogRef },
          { provide: MAT_DIALOG_DATA, useValue: data },
        ],
      })
      .compileComponents();

    const fixture = TestBed.createComponent(UpdateOrderStatusDialogComponent);
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    dialogRef.close.mockReset();
  });

  // `<label for>` cannot name a mat-select — the id lands on a role="combobox"
  // div, which is not a labelable element.
  it('names the status select through mat-label rather than a label[for]', async () => {
    const fixture = await build();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.querySelector('label[for="order-status-target"]')).toBeNull();
    expect(host.querySelector('mat-form-field mat-label')?.textContent).toContain(
      'orders.transitions.selectLabel',
    );
  });

  it('refuses to close without a target status', async () => {
    const fixture = await build();

    fixture.componentInstance.submit();

    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  // The comment is optional and is trimmed to null, so an all-whitespace note
  // never lands on the history row.
  it('closes with the chosen move and a trimmed comment', async () => {
    const fixture = await build();
    fixture.componentInstance.form.setValue({
      target: OrderStatus.SHIPPED,
      comment: '  handed to courier  ',
    });

    fixture.componentInstance.submit();

    expect(dialogRef.close).toHaveBeenCalledWith({
      status: OrderStatus.SHIPPED,
      comment: 'handed to courier',
    });
  });

  it('closes with nothing when dismissed', async () => {
    const fixture = await build();

    fixture.componentInstance.close();

    expect(dialogRef.close).toHaveBeenCalledWith(null);
  });
});

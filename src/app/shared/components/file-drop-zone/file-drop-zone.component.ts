import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';
import { AppImageComponent, type ImageSource } from '@cartjoin/dashboard-core/image';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/**
 * Reusable drag-and-drop file picker zone.
 *
 * Wraps a native `<input type="file">` in a styled dropzone: clicking opens
 * the picker, dropping files onto it runs the same handler. Shows a prompt,
 * a hint, and — for image accepts — thumbnails of chosen files with remove
 * buttons.
 *
 * Validation (types, size, count) stays with the caller: the component only
 * extracts `File[]` from the drop/picker event and hands them over; the
 * caller decides what to keep and renders the result through `previews()`.
 * Bump `clearToken` to clear the native input (e.g. after remove-all).
 */
@Component({
  selector: 'app-file-drop-zone',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ImagePreviewComponent, AppImageComponent, TranslatePipe],
  templateUrl: './file-drop-zone.component.html',
  styleUrl: './file-drop-zone.component.scss',
})
export class FileDropZoneComponent {
  /** Native input attrs. */
  readonly inputId = input.required<string>();
  readonly accept = input<string>('image/jpeg,image/png,image/jpg,image/webp');
  readonly multiple = input<boolean>(false);
  readonly disabled = input<boolean>(false);
  readonly removeTestId = input<string | null>(null);

  /** i18n keys. */
  readonly promptKey = input<string>('products.form.gallery.add');
  readonly hintKey = input<string>('');

  /** `aria-describedby` for the native input — lets a caller link hint or
   *  error text that lives outside this zone (the input is encapsulated
   *  here, so only the caller knows those ids). */
  readonly inputDescribedBy = input<string | null>(null);

  /** Image previews (object URLs) rendered inside the zone; empty = none. */
  readonly previews = input<readonly { url: string; name: string; sources?: readonly ImageSource[] }[]>([]);

  /** Bumped by the parent to clear the native input (e.g. after remove-all). */
  readonly clearToken = input<number>(0);

  /** Files picked via the dialog or dropped onto the zone. */
  readonly filesSelected = output<File[]>();

  /** A preview thumbnail's remove button was clicked (index within `previews()`). */
  readonly previewRemoved = output<number>();

  readonly dragging = signal(false);

  private readonly nativeInput = viewChild.required<ElementRef<HTMLInputElement>>('input');

  readonly isImageAccept = computed(() => this.accept().includes('image/'));

  constructor() {
    // Clear the native input whenever the parent bumps the token, so
    // re-selecting the same file after remove-all still fires `change`.
    effect(() => {
      if (this.clearToken() > 0) {
        this.nativeInput().nativeElement.value = '';
      }
    });
  }

  onPickerChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.emit(Array.from(input.files ?? []));
  }

  onDragOver(event: DragEvent): void {
    if (this.disabled()) return;
    event.preventDefault();
    this.dragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    if (this.disabled()) return;
    this.emit(Array.from(event.dataTransfer?.files ?? []));
  }

  removePreview(index: number): void {
    this.previewRemoved.emit(index);
  }

  private emit(files: File[]): void {
    if (files.length === 0) return;
    this.filesSelected.emit(this.multiple() ? files : files.slice(0, 1));
    // Allow re-selecting the same file from the dialog on the next pass.
    this.nativeInput().nativeElement.value = '';
  }
}

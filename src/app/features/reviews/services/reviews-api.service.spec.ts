import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { apiUrl } from '../../../../testing/api-url';
import { QuestionsApiService } from './questions-api.service';
import { ReviewsApiService } from './reviews-api.service';

/**
 * R5 — the review/question queues had no way to ask the server for
 * "awaiting reply" / "awaiting answer", so the chip could only be derived from
 * whichever page happened to be loaded. `hasResponse`/`hasAnswer` are the
 * server-side filters that fix that.
 */
describe('Reviews and questions list filters', () => {
  let http: HttpTestingController;
  let reviews: ReviewsApiService;
  let questions: QuestionsApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    reviews = TestBed.inject(ReviewsApiService);
    questions = TestBed.inject(QuestionsApiService);
  });

  afterEach(() => http.verify());

  it('forwards hasResponse on the review list', () => {
    reviews.list({ hasResponse: 0 }).subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('reviews'));
    expect(request.request.params.get('hasResponse')).toBe('0');
    request.flush({ data: [], pagination: {} });
  });

  it('omits hasResponse entirely when the filter is not set', () => {
    reviews.list({}).subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('reviews'));
    expect(request.request.params.has('hasResponse')).toBe(false);
    request.flush({ data: [], pagination: {} });
  });

  it('forwards hasAnswer on the question list', () => {
    questions.list({ hasAnswer: 1 }).subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('questions'));
    expect(request.request.params.get('hasAnswer')).toBe('1');
    request.flush({ data: [], pagination: {} });
  });

  it('omits hasAnswer entirely when the filter is not set', () => {
    questions.list({}).subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('questions'));
    expect(request.request.params.has('hasAnswer')).toBe(false);
    request.flush({ data: [], pagination: {} });
  });
});

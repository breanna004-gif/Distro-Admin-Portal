import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';
import { describe, beforeEach, afterEach, it, expect } from 'vitest';
import { Trip } from '../models/trip.model';
import { TripManagementService } from './trip-management.service';

describe('TripManagementService', () => {
  let service: TripManagementService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(TripManagementService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('updates the trip driver through the assign endpoint', () => {
    let updatedTrip: Trip | undefined;
    const driverId = '11111111-1111-1111-1111-111111111111';

    service.assignDriver('trip-1', driverId).subscribe(trip => {
      updatedTrip = trip;
    });

    const request = httpTesting.expectOne('/api/v1/trips/trip-1/assign');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ riderId: driverId, clearVehicle: false });
    request.flush({
      id: 'trip-1',
      tripNumber: 'TRIP-001',
      status: 'SCHEDULED',
      riderId: driverId,
      driverName: 'Replacement Driver',
      shipmentReferences: ['SHP-001']
    });

    expect(updatedTrip).toMatchObject({
      id: 'trip-1',
      driverId,
      driverName: 'Replacement Driver',
      shipmentReferences: ['SHP-001']
    });
  });

  it('deletes a trip by id', () => {
    service.deleteTrip('trip-1').subscribe();

    const request = httpTesting.expectOne('/api/v1/trips/trip-1');
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
  });
});

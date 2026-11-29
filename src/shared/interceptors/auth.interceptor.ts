import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Auth, user } from '@angular/fire/auth';
import { catchError, from, mergeMap, take, throwError } from 'rxjs';
import { SERVER_URL, TRADING_URL } from '../../environments/environment';

// Our own backends: node-mongoose-server (auth, files) and trading-signal-server (stocks).
const OWN_BACKENDS = [SERVER_URL, TRADING_URL];

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // Only our own backends get the Firebase login token; requests to any other host
  // (CDNs, S3 links, third-party APIs) are sent without it.
  if (!OWN_BACKENDS.some((base) => req.url.startsWith(base))) {
    return next(req);
  }

  const auth = inject(Auth); // Inject Auth in a function-based approach

  return user(auth).pipe(
    take(1),
    mergeMap((firebaseUser) =>
      firebaseUser
        ? from(firebaseUser.getIdToken()).pipe(
            mergeMap((token) =>
              next(
                req.clone({
                  setHeaders: { Authorization: `Bearer ${token}` },
                })
              )
            )
          )
        : next(req)
    ),
    catchError((err) => {
      console.error('HTTP error:', err.status, err.error?.message || err.message);
      return throwError(() => err);
    })
  );
};

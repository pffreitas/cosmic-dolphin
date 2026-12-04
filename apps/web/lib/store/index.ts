import { configureStore } from "@reduxjs/toolkit";
import bookmarksReducer from "./slices/bookmarksSlice";
import homeReducer from "./slices/homeSlice";
import realtimeReducer from "./slices/realtimeSlice";

export function makeStore() {
  return configureStore({
    reducer: {
      bookmarks: bookmarksReducer,
      home: homeReducer,
      realtime: realtimeReducer,
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware({}),
  });
}

export const store = makeStore();

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];

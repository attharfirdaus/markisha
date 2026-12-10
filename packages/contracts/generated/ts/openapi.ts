export interface paths {
    "/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Health check */
        get: operations["getHealth"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/public/lots": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List lot snapshots
         * @description Free slots, status colour, occupancy and freshness for every active lot (F-03, F-04).
         */
        get: operations["listPublicLots"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/public/lots/{lot_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get one lot snapshot with per-block status */
        get: operations["getPublicLot"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/public/lots/{lot_id}/prediction": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Predict free slots on arrival
         * @description Horizon 5 to 15 minutes (F-12). The response states `method` (`baseline` or `model`).
         */
        get: operations["getLotPrediction"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/public/lots/{lot_id}/forecast": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Forecast free slots per hour
         * @description Hourly forecast for one Jakarta calendar day (F-12, L3). The seasonal baseline uses the same hour and weekday over the review period. `free_low` and `free_high` are the one-standard-deviation band.
         */
        get: operations["getLotForecast"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/public/events": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Public event calendar
         * @description Events overlapping `[from, to)` (F-09).
         */
        get: operations["listPublicEvents"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/public/event-mode": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Announced and active events with sorted alternatives
         * @description Alternatives are set by UPT K3L (RB-13); internal ones are sorted by free slots, most first (F-09).
         */
        get: operations["getEventMode"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/public/displays/{display_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Payload for one screen
         * @description Lots, direction and status for a display (F-03, RB-08).
         */
        get: operations["getDisplayPayload"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/public/stream": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Live updates (Server-Sent Events)
         * @description Server-Sent Events stream for web and screens (N-02: lot change visible within 5 s).
         *     Each message has `event: <type>` and `data: <JSON envelope>`. Envelope `{type, emitted_at, data}`.
         *
         *     | `event` | `data` schema |
         *     |---|---|
         *     | `lot.snapshot.updated` | [LotSnapshotUpdated](#/components/schemas/LotSnapshotUpdated) |
         *     | `event_mode.updated` | [EventModeUpdated](#/components/schemas/EventModeUpdated) |
         */
        get: operations["streamPublicUpdates"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/ingest/cameras/{camera_id}/config": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Slot polygons and thresholds for a camera */
        get: operations["getCameraConfig"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/ingest/cameras/{camera_id}/observations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Submit a debounced slot-observation batch (also the heartbeat)
         * @description Idempotent on `observation_id` (N-09): resending after a network outage returns `duplicate: true`
         *     and stores nothing new. Reusing an `observation_id` with a different body is `409`.
         */
        post: operations["ingestObservations"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/ingest/cameras/{camera_id}/violations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Report a car outside the markings, with a photo
         * @description Idempotent on (`camera_id`, `track_id`, `started_at`). The photo is stored temporarily and deleted
         *     when the notification is resolved or expires (RB-09). No plate is read or stored (N-04).
         */
        post: operations["ingestViolation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/officer/notifications/{notification_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Notification detail with a signed photo URL */
        get: operations["getOfficerNotification"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/officer/notifications/{notification_id}/acknowledge": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Mark a notification as received (K1, K10) */
        post: operations["acknowledgeNotification"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/officer/notifications/{notification_id}/resolve": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Mark a notification as done (K5)
         * @description Closing deletes the stored photo and nulls `photo_ref` (RB-09). Not allowed before acknowledge (`409`).
         */
        post: operations["resolveNotification"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dashboard login (temporary local accounts)
         * @description Open to every dashboard role (`head_security`, `upt_k3l`, `leadership`, `system_admin`).
         */
        post: operations["login"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/lots": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List lots */
        get: operations["listLots"];
        put?: never;
        /** Create a lot */
        post: operations["createLot"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/lots/{lot_id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lot_id: components["parameters"]["LotIdPath"];
            };
            cookie?: never;
        };
        /** Get a lot */
        get: operations["getLot"];
        put?: never;
        post?: never;
        /**
         * Delete a lot
         * @description `409` while blocks, events or displays still reference it; deactivate with `is_active: false` instead.
         */
        delete: operations["deleteLot"];
        options?: never;
        head?: never;
        /** Update a lot */
        patch: operations["updateLot"];
        trace?: never;
    };
    "/admin/lots/{lot_id}/blocks": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lot_id: components["parameters"]["LotIdPath"];
            };
            cookie?: never;
        };
        /** List blocks of a lot */
        get: operations["listBlocks"];
        put?: never;
        /** Create a block in a lot */
        post: operations["createBlock"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/blocks/{block_id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                block_id: components["parameters"]["BlockIdPath"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete a block and its slots */
        delete: operations["deleteBlock"];
        options?: never;
        head?: never;
        /** Update a block */
        patch: operations["updateBlock"];
        trace?: never;
    };
    "/admin/blocks/{block_id}/slots": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                block_id: components["parameters"]["BlockIdPath"];
            };
            cookie?: never;
        };
        /**
         * List all slots of a block
         * @description Not paginated; the slot set of a block is edited and replaced as a whole.
         */
        get: operations["listSlots"];
        /** Replace all slot polygons of a block */
        put: operations["replaceSlots"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/cameras": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List cameras */
        get: operations["listCameras"];
        put?: never;
        /** Register a camera */
        post: operations["createCamera"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/cameras/{camera_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Update a camera */
        patch: operations["updateCamera"];
        trace?: never;
    };
    "/admin/config/thresholds": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get business-rule thresholds */
        get: operations["getThresholds"];
        /** Replace business-rule thresholds */
        put: operations["replaceThresholds"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/events": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List events */
        get: operations["listEvents"];
        put?: never;
        /**
         * Register an event
         * @description Must be registered at least `event_announce_days_before` days ahead (RB-12), otherwise `422`.
         */
        post: operations["createEvent"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/events/{event_id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                event_id: components["parameters"]["EventIdPath"];
            };
            cookie?: never;
        };
        /** Get an event */
        get: operations["getEvent"];
        put?: never;
        post?: never;
        /** Delete an event */
        delete: operations["deleteEvent"];
        options?: never;
        head?: never;
        /** Update an event */
        patch: operations["updateEvent"];
        trace?: never;
    };
    "/admin/officers": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List officers
         * @description Includes phone numbers (personal data, §15).
         */
        get: operations["listOfficers"];
        put?: never;
        /** Register an officer */
        post: operations["createOfficer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/officers/{officer_id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                officer_id: components["parameters"]["OfficerIdPath"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Remove an officer */
        delete: operations["deleteOfficer"];
        options?: never;
        head?: never;
        /** Update an officer */
        patch: operations["updateOfficer"];
        trace?: never;
    };
    "/admin/shifts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List shift assignments */
        get: operations["listShifts"];
        put?: never;
        /** Assign an officer to lots for a time range */
        post: operations["createShift"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/shifts/{shift_id}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                shift_id: components["parameters"]["ShiftIdPath"];
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete a shift assignment */
        delete: operations["deleteShift"];
        options?: never;
        head?: never;
        /** Update a shift assignment */
        patch: operations["updateShift"];
        trace?: never;
    };
    "/admin/incidents": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List incidents */
        get: operations["listIncidents"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/analytics/occupancy": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Occupancy per lot per hour or day
         * @description F-07. Without `lot_id`, returns every lot. Range defaults to the last `review_period_days`.
         */
        get: operations["getOccupancyAnalytics"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/analytics/imbalance": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Occupancy imbalance across lots (K2) */
        get: operations["getImbalanceAnalytics"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/analytics/response-times": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Officer response times (K1, K5, K10) */
        get: operations["getResponseTimeAnalytics"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/reports/events/{event_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Post-event report (F-11) */
        get: operations["getEventReport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/reports/periodic": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Periodic report for leadership (F-11) */
        get: operations["getPeriodicReport"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/displays": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List displays */
        get: operations["listDisplays"];
        put?: never;
        /** Create a display */
        post: operations["createDisplay"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/displays/{display_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Update a display */
        patch: operations["updateDisplay"];
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /**
         * BoundingBox
         * @description Axis-aligned box in camera-frame pixels.
         * @example {
         *       "x": 412,
         *       "y": 280,
         *       "width": 180,
         *       "height": 96
         *     }
         */
        BoundingBox: {
            x: number;
            y: number;
            width: number;
            height: number;
        };
        /**
         * GeoPoint
         * @description WGS84 coordinate.
         * @example {
         *       "lat": -6.8915,
         *       "lng": 107.6107
         *     }
         */
        GeoPoint: {
            lat: number;
            lng: number;
        };
        /**
         * Health
         * @description Liveness response of `GET /health`.
         * @example {
         *       "status": "ok",
         *       "api_version": "0.1.0",
         *       "time": "2026-12-06T02:15:00Z"
         *     }
         */
        Health: {
            /** @enum {string} */
            status: "ok";
            /** @description Contract `info.version` the server implements. */
            api_version: string;
            time: components["schemas"]["Timestamp"];
        };
        /**
         * LotId
         * @description Human-readable lot slug, e.g. `labtek-5`, `aula-timur`.
         * @example labtek-5
         */
        LotId: string;
        /**
         * PageInfo
         * @description Cursor pagination metadata. `next_cursor` is null on the last page.
         * @example {
         *       "next_cursor": "eyJpZCI6ImxhYnRlay04In0",
         *       "limit": 50
         *     }
         */
        PageInfo: {
            next_cursor: string | null;
            limit: number;
        };
        /**
         * Polygon
         * @description Slot polygon in camera-frame pixel coordinates: at least 3 `[x, y]` points.
         * @example [
         *       [
         *         120,
         *         340
         *       ],
         *       [
         *         260,
         *         340
         *       ],
         *       [
         *         270,
         *         520
         *       ],
         *       [
         *         110,
         *         520
         *       ]
         *     ]
         */
        Polygon: [
            number,
            number
        ][];
        /**
         * Problem
         * @description Error body per RFC 9457 (`application/problem+json`). Extension members are allowed.
         * @example {
         *       "type": "about:blank",
         *       "title": "Not Found",
         *       "status": 404,
         *       "detail": "Lot 'labtek-99' does not exist.",
         *       "instance": "/api/v1/public/lots/labtek-99"
         *     }
         */
        Problem: {
            /**
             * Format: uri-reference
             * @default about:blank
             */
            type: string;
            title: string;
            status: number;
            detail?: string;
            /** Format: uri-reference */
            instance?: string;
        };
        /**
         * Slug
         * @description Human-readable slug for configured infrastructure (blocks, cameras, slots, displays).
         * @example labtek-5-b1
         */
        Slug: string;
        /**
         * Timestamp
         * Format: date-time
         * @description RFC 3339 timestamp in UTC with a `Z` suffix (N-10). Clients render in Asia/Jakarta.
         * @example 2026-12-06T02:15:00Z
         */
        Timestamp: string;
        /**
         * Uuid
         * Format: uuid
         * @description UUID identifier (incidents, notifications, observations, events, officers, shifts).
         * @example 7d4f2a3e-1c5b-4e8a-9f0d-2b6c8e1a4d57
         */
        Uuid: string;
        /**
         * Block
         * @description Camera-covered block inside a lot.
         * @example {
         *       "id": "labtek-5-b1",
         *       "lot_id": "labtek-5",
         *       "name": "Blok 1 (utara)",
         *       "camera_id": "cam-labtek-5-b1"
         *     }
         */
        Block: {
            id: components["schemas"]["Slug"];
            lot_id: components["schemas"]["LotId"];
            name: string;
            camera_id: components["schemas"]["Slug"] | null;
        };
        /**
         * BlockCreate
         * @description Create a block; `lot_id` comes from the path.
         * @example {
         *       "id": "labtek-5-b2",
         *       "name": "Blok 2 (selatan)"
         *     }
         */
        BlockCreate: {
            id: components["schemas"]["Block"]["id"];
            name: components["schemas"]["Block"]["name"];
            camera_id?: components["schemas"]["Block"]["camera_id"];
        };
        /**
         * BlockList
         * @description One page of Block items.
         * @example {
         *       "data": [
         *         {
         *           "id": "labtek-5-b1",
         *           "lot_id": "labtek-5",
         *           "name": "Blok 1 (utara)",
         *           "camera_id": "cam-labtek-5-b1"
         *         }
         *       ],
         *       "page": {
         *         "next_cursor": null,
         *         "limit": 50
         *       }
         *     }
         */
        BlockList: {
            data: components["schemas"]["Block"][];
            page: components["schemas"]["PageInfo"];
        };
        /**
         * BlockPatch
         * @description Partial update of a block.
         * @example {
         *       "camera_id": "cam-labtek-5-b2"
         *     }
         */
        BlockPatch: {
            name?: components["schemas"]["Block"]["name"];
            camera_id?: components["schemas"]["Block"]["camera_id"];
        };
        /**
         * BlockSnapshot
         * @description Derived per-block status. Counts are null when the block is stale.
         * @example {
         *       "block_id": "labtek-5-b1",
         *       "name": "Blok 1 (utara)",
         *       "total_slots": 20,
         *       "occupied": 14,
         *       "free": 6,
         *       "status": "yellow",
         *       "updated_at": "2026-12-06T02:15:00Z",
         *       "is_stale": false
         *     }
         */
        BlockSnapshot: {
            block_id: components["schemas"]["Slug"];
            name: string;
            total_slots: number;
            occupied: number | null;
            free: number | null;
            status: components["schemas"]["LotStatus"];
            updated_at: components["schemas"]["Timestamp"] | null;
            is_stale: boolean;
        };
        /**
         * Camera
         * @description Camera covering one block. `last_seen_at` and `health` are server-managed.
         * @example {
         *       "id": "cam-labtek-5-b1",
         *       "block_id": "labtek-5-b1",
         *       "source": {
         *         "type": "rtsp",
         *         "uri": "rtsp://10.0.0.21/stream1"
         *       },
         *       "last_seen_at": "2026-12-06T02:15:00Z",
         *       "health": "online"
         *     }
         */
        Camera: {
            id: components["schemas"]["Slug"];
            block_id: components["schemas"]["Slug"];
            source: {
                /** @enum {string} */
                type: "rtsp" | "http" | "file";
                uri: string;
            };
            last_seen_at: components["schemas"]["Timestamp"] | null;
            /** @enum {string} */
            health: "online" | "offline" | "unknown";
        };
        /**
         * CameraCreate
         * @description Register a camera.
         * @example {
         *       "id": "cam-labtek-8-b1",
         *       "block_id": "labtek-8-b1",
         *       "source": {
         *         "type": "file",
         *         "uri": "/data/recordings/labtek-8.mp4"
         *       }
         *     }
         */
        CameraCreate: {
            id: components["schemas"]["Camera"]["id"];
            block_id: components["schemas"]["Camera"]["block_id"];
            source: components["schemas"]["Camera"]["source"];
        };
        /**
         * CameraList
         * @description One page of Camera items.
         * @example {
         *       "data": [
         *         {
         *           "id": "cam-labtek-5-b1",
         *           "block_id": "labtek-5-b1",
         *           "source": {
         *             "type": "rtsp",
         *             "uri": "rtsp://10.0.0.21/stream1"
         *           },
         *           "last_seen_at": "2026-12-06T02:15:00Z",
         *           "health": "online"
         *         }
         *       ],
         *       "page": {
         *         "next_cursor": null,
         *         "limit": 50
         *       }
         *     }
         */
        CameraList: {
            data: components["schemas"]["Camera"][];
            page: components["schemas"]["PageInfo"];
        };
        /**
         * CameraPatch
         * @description Partial update of a camera.
         * @example {
         *       "source": {
         *         "type": "rtsp",
         *         "uri": "rtsp://10.0.0.22/stream1"
         *       }
         *     }
         */
        CameraPatch: {
            block_id?: components["schemas"]["Camera"]["block_id"];
            source?: components["schemas"]["Camera"]["source"];
        };
        /**
         * Display
         * @description Screen configuration (RB-08).
         * @example {
         *       "id": "gerbang-utara",
         *       "name": "Layar gerbang utara",
         *       "lots": [
         *         {
         *           "lot_id": "labtek-5",
         *           "direction": "lurus"
         *         },
         *         {
         *           "lot_id": "labtek-8",
         *           "direction": "kiri"
         *         }
         *       ]
         *     }
         */
        Display: {
            id: components["schemas"]["Slug"];
            name: string;
            lots: {
                lot_id: components["schemas"]["LotId"];
                /** @description Free-text direction shown on the screen, e.g. 'kiri'. */
                direction: string;
            }[];
        };
        /**
         * DisplayList
         * @description One page of Display items.
         * @example {
         *       "data": [
         *         {
         *           "id": "gerbang-utara",
         *           "name": "Layar gerbang utara",
         *           "lots": [
         *             {
         *               "lot_id": "labtek-5",
         *               "direction": "lurus"
         *             },
         *             {
         *               "lot_id": "labtek-8",
         *               "direction": "kiri"
         *             }
         *           ]
         *         }
         *       ],
         *       "page": {
         *         "next_cursor": null,
         *         "limit": 50
         *       }
         *     }
         */
        DisplayList: {
            data: components["schemas"]["Display"][];
            page: components["schemas"]["PageInfo"];
        };
        /**
         * DisplayPatch
         * @description Partial update of a display.
         * @example {
         *       "name": "Layar gerbang utara (baru)"
         *     }
         */
        DisplayPatch: {
            name?: components["schemas"]["Display"]["name"];
            lots?: components["schemas"]["Display"]["lots"];
        };
        /**
         * DisplayPayload
         * @description Everything a screen renders: free slots, colour and direction per lot.
         * @example {
         *       "display_id": "gerbang-utara",
         *       "name": "Layar gerbang utara",
         *       "generated_at": "2026-12-06T02:15:00Z",
         *       "lots": [
         *         {
         *           "direction": "lurus",
         *           "snapshot": {
         *             "lot_id": "labtek-5",
         *             "name": "Labtek V",
         *             "kind": "faculty_lot",
         *             "total_slots": 38,
         *             "occupied": 25,
         *             "free": 13,
         *             "occupancy_pct": 65.8,
         *             "status": "yellow",
         *             "updated_at": "2026-12-06T02:15:00Z",
         *             "is_stale": false,
         *             "is_partial": true,
         *             "blocks": [
         *               {
         *                 "block_id": "labtek-5-b1",
         *                 "name": "Blok 1 (utara)",
         *                 "total_slots": 20,
         *                 "occupied": 14,
         *                 "free": 6,
         *                 "status": "yellow",
         *                 "updated_at": "2026-12-06T02:15:00Z",
         *                 "is_stale": false
         *               },
         *               {
         *                 "block_id": "labtek-5-b2",
         *                 "name": "Blok 2 (selatan)",
         *                 "total_slots": 18,
         *                 "occupied": null,
         *                 "free": null,
         *                 "status": "unavailable",
         *                 "updated_at": "2026-12-06T02:11:40Z",
         *                 "is_stale": true
         *               }
         *             ]
         *           }
         *         }
         *       ]
         *     }
         */
        DisplayPayload: {
            display_id: components["schemas"]["Slug"];
            name: string;
            generated_at: components["schemas"]["Timestamp"];
            lots: {
                direction: string;
                snapshot: components["schemas"]["LotSnapshot"];
            }[];
        };
        /**
         * Event
         * @description Campus event registered by UPT K3L at least H-3 (RB-12).
         * @example {
         *       "id": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
         *       "name": "Wisuda Oktober",
         *       "starts_at": "2026-12-12T01:00:00Z",
         *       "ends_at": "2026-12-12T07:00:00Z",
         *       "affected_lot_ids": [
         *         "aula-timur",
         *         "aula-barat"
         *       ],
         *       "alternatives": [
         *         {
         *           "lot_id": "labtek-8"
         *         },
         *         {
         *           "label": "Sabuga",
         *           "note": "Di luar area kajian; jalan kaki ±10 menit."
         *         }
         *       ],
         *       "announce_from": "2026-12-09T01:00:00Z",
         *       "created_by": "upt-k3l-user-1"
         *     }
         */
        Event: {
            id: components["schemas"]["Uuid"];
            name: string;
            starts_at: components["schemas"]["Timestamp"];
            ends_at: components["schemas"]["Timestamp"];
            affected_lot_ids: components["schemas"]["LotId"][];
            alternatives: components["schemas"]["EventAlternative"][];
            announce_from: components["schemas"]["Timestamp"];
            /** @description Dashboard user id of the creator. */
            created_by: string;
        };
        /**
         * EventAlternative
         * @description Alternative parking set by UPT K3L, not chosen by the system (RB-13). Either an internal lot (`lot_id`, shown with live status) or an external location shown as text only (e.g. Sabuga).
         * @example {
         *       "lot_id": "labtek-8"
         *     }
         */
        EventAlternative: {
            lot_id: components["schemas"]["LotId"];
        } | {
            label: string;
            note?: string | null;
        };
        /**
         * EventCreate
         * @description Register an event. `announce_from` defaults to `starts_at` minus `event_announce_days_before`.
         * @example {
         *       "name": "Wisuda Oktober",
         *       "starts_at": "2026-12-12T01:00:00Z",
         *       "ends_at": "2026-12-12T07:00:00Z",
         *       "affected_lot_ids": [
         *         "aula-timur",
         *         "aula-barat"
         *       ],
         *       "alternatives": [
         *         {
         *           "lot_id": "labtek-8"
         *         },
         *         {
         *           "label": "Sabuga",
         *           "note": "Di luar area kajian; jalan kaki ±10 menit."
         *         }
         *       ]
         *     }
         */
        EventCreate: {
            name: components["schemas"]["Event"]["name"];
            starts_at: components["schemas"]["Event"]["starts_at"];
            ends_at: components["schemas"]["Event"]["ends_at"];
            affected_lot_ids: components["schemas"]["Event"]["affected_lot_ids"];
            alternatives: components["schemas"]["Event"]["alternatives"];
            announce_from?: components["schemas"]["Event"]["announce_from"];
        };
        /**
         * EventList
         * @description One page of Event items.
         * @example {
         *       "data": [
         *         {
         *           "id": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
         *           "name": "Wisuda Oktober",
         *           "starts_at": "2026-12-12T01:00:00Z",
         *           "ends_at": "2026-12-12T07:00:00Z",
         *           "affected_lot_ids": [
         *             "aula-timur",
         *             "aula-barat"
         *           ],
         *           "alternatives": [
         *             {
         *               "lot_id": "labtek-8"
         *             },
         *             {
         *               "label": "Sabuga",
         *               "note": "Di luar area kajian; jalan kaki ±10 menit."
         *             }
         *           ],
         *           "announce_from": "2026-12-09T01:00:00Z",
         *           "created_by": "upt-k3l-user-1"
         *         }
         *       ],
         *       "page": {
         *         "next_cursor": null,
         *         "limit": 50
         *       }
         *     }
         */
        EventList: {
            data: components["schemas"]["Event"][];
            page: components["schemas"]["PageInfo"];
        };
        /**
         * EventMode
         * @description Announced or active events. `phase` is `announced` from `announce_from`, and `active` from `starts_at` minus `event_mode_lead_minutes` until `ends_at` (affected lots are labelled "Area acara"). Internal alternatives are sorted by `free` descending; external ones follow as text.
         * @example {
         *       "generated_at": "2026-12-06T02:15:00Z",
         *       "events": [
         *         {
         *           "event": {
         *             "id": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
         *             "name": "Wisuda Oktober",
         *             "starts_at": "2026-12-12T01:00:00Z",
         *             "ends_at": "2026-12-12T07:00:00Z",
         *             "affected_lot_ids": [
         *               "aula-timur",
         *               "aula-barat"
         *             ],
         *             "alternatives": [
         *               {
         *                 "lot_id": "labtek-8"
         *               },
         *               {
         *                 "label": "Sabuga",
         *                 "note": "Di luar area kajian; jalan kaki ±10 menit."
         *               }
         *             ],
         *             "announce_from": "2026-12-09T01:00:00Z"
         *           },
         *           "phase": "announced",
         *           "alternatives": [
         *             {
         *               "lot_id": "labtek-8",
         *               "name": "Labtek VIII",
         *               "free": 11,
         *               "status": "light_green"
         *             },
         *             {
         *               "label": "Sabuga",
         *               "note": "Di luar area kajian; jalan kaki ±10 menit."
         *             }
         *           ]
         *         }
         *       ]
         *     }
         */
        EventMode: {
            generated_at: components["schemas"]["Timestamp"];
            events: {
                event: components["schemas"]["PublicEvent"];
                /** @enum {string} */
                phase: "announced" | "active";
                alternatives: ({
                    lot_id: components["schemas"]["LotId"];
                    name: string;
                    free: number | null;
                    status: components["schemas"]["LotStatus"];
                } | {
                    label: string;
                    note?: string | null;
                })[];
            }[];
        };
        /**
         * EventPatch
         * @description Partial update of an event.
         * @example {
         *       "ends_at": "2026-12-12T08:00:00Z"
         *     }
         */
        EventPatch: {
            name?: components["schemas"]["Event"]["name"];
            starts_at?: components["schemas"]["Event"]["starts_at"];
            ends_at?: components["schemas"]["Event"]["ends_at"];
            affected_lot_ids?: components["schemas"]["Event"]["affected_lot_ids"];
            alternatives?: components["schemas"]["Event"]["alternatives"];
            announce_from?: components["schemas"]["Event"]["announce_from"];
        };
        /**
         * EventReport
         * @description Post-event report (F-11). `vehicles_entered_after_full` is null while no gate-log source exists (OQ-7).
         * @example {
         *       "event_id": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
         *       "generated_at": "2026-12-12T08:00:00Z",
         *       "pockets": [
         *         {
         *           "lot_id": "aula-timur",
         *           "threshold_reached_at": "2026-12-12T00:40:00Z",
         *           "full_at": "2026-12-12T00:55:00Z"
         *         }
         *       ],
         *       "alternatives": [
         *         {
         *           "lot_id": "labtek-8",
         *           "avg_occupancy_pct": 81.2,
         *           "max_occupancy_pct": 100
         *         }
         *       ],
         *       "early_warnings": {
         *         "count": 2,
         *         "median_ack_seconds": 75
         *       },
         *       "vehicles_entered_after_full": null
         *     }
         */
        EventReport: {
            event_id: components["schemas"]["Uuid"];
            generated_at: components["schemas"]["Timestamp"];
            pockets: {
                lot_id: components["schemas"]["LotId"];
                threshold_reached_at: components["schemas"]["Timestamp"] | null;
                full_at: components["schemas"]["Timestamp"] | null;
            }[];
            alternatives: {
                lot_id: components["schemas"]["LotId"];
                avg_occupancy_pct: number | null;
                max_occupancy_pct: number | null;
            }[];
            early_warnings: {
                count: number;
                median_ack_seconds: number | null;
            };
            vehicles_entered_after_full: number | null;
        };
        /**
         * Forecast
         * @description Hourly free-slot forecast for one lot and one Jakarta calendar day (F-12, L3). The seasonal baseline uses the same hour and weekday over the review period. `free_low` and `free_high` are the one-standard-deviation band.
         * @example {
         *       "lot_id": "labtek-8",
         *       "date": "2026-12-10",
         *       "generated_at": "2026-12-10T04:00:00Z",
         *       "method": "seasonal_baseline",
         *       "points": [
         *         {
         *           "at": "2026-12-10T02:00:00Z",
         *           "predicted_free": 4,
         *           "predicted_occupied": 27,
         *           "predicted_occupancy_pct": 87.1,
         *           "free_low": 2,
         *           "free_high": 7,
         *           "sample_count": 4
         *         },
         *         {
         *           "at": "2026-12-10T07:00:00Z",
         *           "predicted_free": 9,
         *           "predicted_occupied": 22,
         *           "predicted_occupancy_pct": 71,
         *           "free_low": 6,
         *           "free_high": 12,
         *           "sample_count": 4
         *         },
         *         {
         *           "at": "2026-12-10T11:00:00Z",
         *           "predicted_free": 18,
         *           "predicted_occupied": 13,
         *           "predicted_occupancy_pct": 41.9,
         *           "free_low": 14,
         *           "free_high": 21,
         *           "sample_count": 4
         *         }
         *       ]
         *     }
         */
        Forecast: {
            lot_id: components["schemas"]["LotId"];
            /**
             * Format: date
             * @description Jakarta calendar date (YYYY-MM-DD).
             */
            date: string;
            generated_at: components["schemas"]["Timestamp"];
            /**
             * @description `seasonal_baseline` uses historical occupancy; `current` falls back to the current free count when history is too short.
             * @enum {string}
             */
            method: "seasonal_baseline" | "current";
            points: {
                at: components["schemas"]["Timestamp"];
                predicted_free: number;
                predicted_occupied: number;
                predicted_occupancy_pct: number;
                free_low: number;
                free_high: number;
                sample_count: number;
            }[];
        };
        /**
         * ImbalanceReport
         * @description K2: population standard deviation of occupancy across lots per interval.
         * @example {
         *       "from": "2026-12-01T00:00:00Z",
         *       "to": "2026-12-01T00:10:00Z",
         *       "interval_minutes": 5,
         *       "points": [
         *         {
         *           "bucket_start": "2026-12-01T00:00:00Z",
         *           "stddev_occupancy_pct": 21.4,
         *           "lot_count": 4
         *         },
         *         {
         *           "bucket_start": "2026-12-01T00:05:00Z",
         *           "stddev_occupancy_pct": 19.8,
         *           "lot_count": 4
         *         }
         *       ],
         *       "mean_stddev_occupancy_pct": 20.6
         *     }
         */
        ImbalanceReport: {
            from: components["schemas"]["Timestamp"];
            to: components["schemas"]["Timestamp"];
            interval_minutes: number;
            points: {
                bucket_start: components["schemas"]["Timestamp"];
                stddev_occupancy_pct: number | null;
                lot_count: number;
            }[];
            mean_stddev_occupancy_pct: number | null;
        };
        /**
         * Incident
         * @description Something officers must act on. `started_at` is when the condition began (used for K1); `confirmed_at` is when it passed its rule (e.g. after `violation_minutes`). `photo_ref` is nulled when the incident is resolved or expired (RB-09).
         * @example {
         *       "id": "7d4f2a3e-1c5b-4e8a-9f0d-2b6c8e1a4d57",
         *       "type": "outside_marking",
         *       "lot_id": "labtek-5",
         *       "block_id": "labtek-5-b1",
         *       "started_at": "2026-12-06T02:10:12Z",
         *       "confirmed_at": "2026-12-06T02:13:12Z",
         *       "status": "open",
         *       "photo_ref": "photos/7d4f2a3e.jpg",
         *       "event_id": null
         *     }
         */
        Incident: {
            id: components["schemas"]["Uuid"];
            type: components["schemas"]["IncidentType"];
            lot_id: components["schemas"]["LotId"];
            block_id: components["schemas"]["Slug"] | null;
            started_at: components["schemas"]["Timestamp"];
            confirmed_at: components["schemas"]["Timestamp"];
            status: components["schemas"]["IncidentStatus"];
            photo_ref: string | null;
            event_id: components["schemas"]["Uuid"] | null;
        };
        /**
         * IncidentList
         * @description One page of Incident items.
         * @example {
         *       "data": [
         *         {
         *           "id": "7d4f2a3e-1c5b-4e8a-9f0d-2b6c8e1a4d57",
         *           "type": "outside_marking",
         *           "lot_id": "labtek-5",
         *           "block_id": "labtek-5-b1",
         *           "started_at": "2026-12-06T02:10:12Z",
         *           "confirmed_at": "2026-12-06T02:13:12Z",
         *           "status": "open",
         *           "photo_ref": "photos/7d4f2a3e.jpg",
         *           "event_id": null
         *         }
         *       ],
         *       "page": {
         *         "next_cursor": null,
         *         "limit": 50
         *       }
         *     }
         */
        IncidentList: {
            data: components["schemas"]["Incident"][];
            page: components["schemas"]["PageInfo"];
        };
        /**
         * IncidentStatus
         * @description Incident lifecycle.
         * @example open
         * @enum {string}
         */
        IncidentStatus: "open" | "acknowledged" | "resolved" | "expired";
        /**
         * IncidentType
         * @description `outside_marking` (F-02), `lot_full` (F-06), `event_early_warning` (F-10).
         * @example outside_marking
         * @enum {string}
         */
        IncidentType: "outside_marking" | "lot_full" | "event_early_warning";
        /**
         * LoginRequest
         * @description Temporary local-account login (OQ-3).
         * @example {
         *       "username": "upt-k3l-user-1",
         *       "password": "example-only"
         *     }
         */
        LoginRequest: {
            username: string;
            password: string;
        };
        /**
         * LoginResponse
         * @description JWT for the dashboard.
         * @example {
         *       "access_token": "eyJhbGciOiJIUzI1NiJ9.PLACEHOLDER.PLACEHOLDER",
         *       "token_type": "Bearer",
         *       "expires_at": "2026-12-06T10:15:00Z",
         *       "roles": [
         *         "upt_k3l"
         *       ]
         *     }
         */
        LoginResponse: {
            access_token: string;
            /** @enum {string} */
            token_type: "Bearer";
            expires_at: components["schemas"]["Timestamp"];
            roles: ("head_security" | "upt_k3l" | "leadership" | "system_admin")[];
        };
        /**
         * Lot
         * @description Configured parking lot.
         * @example {
         *       "id": "labtek-5",
         *       "name": "Labtek V",
         *       "kind": "faculty_lot",
         *       "location": {
         *         "lat": -6.8907,
         *         "lng": 107.6101
         *       },
         *       "capacity_official": 40,
         *       "is_active": true
         *     }
         */
        Lot: {
            id: components["schemas"]["LotId"];
            name: string;
            kind: components["schemas"]["LotKind"];
            location: components["schemas"]["GeoPoint"];
            /** @description Official capacity from the UPT K3L list. */
            capacity_official: number;
            is_active: boolean;
        };
        /**
         * LotKind
         * @description `faculty_lot`: faculty parking lot. `event_pocket`: event parking pocket (e.g. Aula Timur/Barat).
         * @example faculty_lot
         * @enum {string}
         */
        LotKind: "faculty_lot" | "event_pocket";
        /**
         * LotList
         * @description One page of Lot items.
         * @example {
         *       "data": [
         *         {
         *           "id": "labtek-5",
         *           "name": "Labtek V",
         *           "kind": "faculty_lot",
         *           "location": {
         *             "lat": -6.8907,
         *             "lng": 107.6101
         *           },
         *           "capacity_official": 40,
         *           "is_active": true
         *         }
         *       ],
         *       "page": {
         *         "next_cursor": null,
         *         "limit": 50
         *       }
         *     }
         */
        LotList: {
            data: components["schemas"]["Lot"][];
            page: components["schemas"]["PageInfo"];
        };
        /**
         * LotPatch
         * @description Partial update of a lot. `id` is immutable.
         * @example {
         *       "capacity_official": 42
         *     }
         */
        LotPatch: {
            name?: components["schemas"]["Lot"]["name"];
            kind?: components["schemas"]["Lot"]["kind"];
            location?: components["schemas"]["Lot"]["location"];
            capacity_official?: components["schemas"]["Lot"]["capacity_official"];
            is_active?: components["schemas"]["Lot"]["is_active"];
        };
        /**
         * LotSnapshot
         * @description Derived lot status for public views. `total_slots` counts non-reserved slots only (OQ-2). Counts come from fresh blocks only: if some blocks are stale, `is_partial` is true (OQ-1); if all are stale, `status` is `unavailable` and counts are null (RB-07). `name` and `kind` are included so public clients need no second call.
         * @example {
         *       "lot_id": "labtek-5",
         *       "name": "Labtek V",
         *       "kind": "faculty_lot",
         *       "total_slots": 38,
         *       "occupied": 25,
         *       "free": 13,
         *       "occupancy_pct": 65.8,
         *       "status": "yellow",
         *       "updated_at": "2026-12-06T02:15:00Z",
         *       "is_stale": false,
         *       "is_partial": true,
         *       "blocks": [
         *         {
         *           "block_id": "labtek-5-b1",
         *           "name": "Blok 1 (utara)",
         *           "total_slots": 20,
         *           "occupied": 14,
         *           "free": 6,
         *           "status": "yellow",
         *           "updated_at": "2026-12-06T02:15:00Z",
         *           "is_stale": false
         *         },
         *         {
         *           "block_id": "labtek-5-b2",
         *           "name": "Blok 2 (selatan)",
         *           "total_slots": 18,
         *           "occupied": null,
         *           "free": null,
         *           "status": "unavailable",
         *           "updated_at": "2026-12-06T02:11:40Z",
         *           "is_stale": true
         *         }
         *       ]
         *     }
         */
        LotSnapshot: {
            lot_id: components["schemas"]["LotId"];
            name: string;
            kind: components["schemas"]["LotKind"];
            total_slots: number;
            occupied: number | null;
            free: number | null;
            occupancy_pct: number | null;
            status: components["schemas"]["LotStatus"];
            updated_at: components["schemas"]["Timestamp"] | null;
            is_stale: boolean;
            is_partial: boolean;
            blocks: components["schemas"]["BlockSnapshot"][];
            prediction?: components["schemas"]["Prediction"];
        };
        /**
         * LotSnapshotList
         * @description One page of LotSnapshot items.
         * @example {
         *       "data": [
         *         {
         *           "lot_id": "labtek-5",
         *           "name": "Labtek V",
         *           "kind": "faculty_lot",
         *           "total_slots": 38,
         *           "occupied": 25,
         *           "free": 13,
         *           "occupancy_pct": 65.8,
         *           "status": "yellow",
         *           "updated_at": "2026-12-06T02:15:00Z",
         *           "is_stale": false,
         *           "is_partial": true,
         *           "blocks": [
         *             {
         *               "block_id": "labtek-5-b1",
         *               "name": "Blok 1 (utara)",
         *               "total_slots": 20,
         *               "occupied": 14,
         *               "free": 6,
         *               "status": "yellow",
         *               "updated_at": "2026-12-06T02:15:00Z",
         *               "is_stale": false
         *             },
         *             {
         *               "block_id": "labtek-5-b2",
         *               "name": "Blok 2 (selatan)",
         *               "total_slots": 18,
         *               "occupied": null,
         *               "free": null,
         *               "status": "unavailable",
         *               "updated_at": "2026-12-06T02:11:40Z",
         *               "is_stale": true
         *             }
         *           ]
         *         }
         *       ],
         *       "page": {
         *         "next_cursor": null,
         *         "limit": 50
         *       }
         *     }
         */
        LotSnapshotList: {
            data: components["schemas"]["LotSnapshot"][];
            page: components["schemas"]["PageInfo"];
        };
        /**
         * LotStatus
         * @description Status colour (RB-05), a contract constant, not configuration. Ranges on `occupancy_pct`: `dark_green` 0 to <25; `light_green` 25 to <50; `yellow` 50 to <75; `orange` 75 to <100; `red` 100 (full); `unavailable` data stale or missing (RB-07). The free-slot count is always shown next to the colour (N-05).
         * @example yellow
         * @enum {string}
         */
        LotStatus: "dark_green" | "light_green" | "yellow" | "orange" | "red" | "unavailable";
        /**
         * Notification
         * @description One message about an incident sent to one officer.
         * @example {
         *       "id": "3b9e6c1d-8a2f-4d7e-b5c4-0f1e2d3c4b5a",
         *       "incident_id": "7d4f2a3e-1c5b-4e8a-9f0d-2b6c8e1a4d57",
         *       "officer_id": "c2a1b0d9-e8f7-4a6b-9c5d-4e3f2a1b0c9d",
         *       "channel": "telegram",
         *       "sent_at": "2026-12-06T02:13:15Z",
         *       "delivered_at": "2026-12-06T02:13:17Z",
         *       "acknowledged_at": null,
         *       "resolved_at": null
         *     }
         */
        Notification: {
            id: components["schemas"]["Uuid"];
            incident_id: components["schemas"]["Uuid"];
            officer_id: components["schemas"]["Uuid"];
            /** @enum {string} */
            channel: "telegram";
            sent_at: components["schemas"]["Timestamp"];
            delivered_at: components["schemas"]["Timestamp"] | null;
            acknowledged_at: components["schemas"]["Timestamp"] | null;
            resolved_at: components["schemas"]["Timestamp"] | null;
        };
        /**
         * OccupancySeries
         * @description Utilisation per lot per hour or day (F-07). Occupancy is null for buckets without fresh data.
         * @example {
         *       "granularity": "hour",
         *       "from": "2026-12-01T00:00:00Z",
         *       "to": "2026-12-01T02:00:00Z",
         *       "series": [
         *         {
         *           "lot_id": "labtek-5",
         *           "points": [
         *             {
         *               "bucket_start": "2026-12-01T00:00:00Z",
         *               "avg_occupancy_pct": 72.5,
         *               "max_occupancy_pct": 95,
         *               "violation_count": 1
         *             },
         *             {
         *               "bucket_start": "2026-12-01T01:00:00Z",
         *               "avg_occupancy_pct": null,
         *               "max_occupancy_pct": null,
         *               "violation_count": 0
         *             }
         *           ]
         *         }
         *       ]
         *     }
         */
        OccupancySeries: {
            /** @enum {string} */
            granularity: "hour" | "day";
            from: components["schemas"]["Timestamp"];
            to: components["schemas"]["Timestamp"];
            series: {
                lot_id: components["schemas"]["LotId"];
                points: {
                    bucket_start: components["schemas"]["Timestamp"];
                    avg_occupancy_pct: number | null;
                    max_occupancy_pct: number | null;
                    violation_count: number;
                }[];
            }[];
        };
        /**
         * Officer
         * @description Security officer. `phone_e164` is personal data: visible only to `head_security` and `upt_k3l` (§15).
         * @example {
         *       "id": "c2a1b0d9-e8f7-4a6b-9c5d-4e3f2a1b0c9d",
         *       "name": "Petugas Contoh",
         *       "phone_e164": "+620000000000",
         *       "role": "patrol"
         *     }
         */
        Officer: {
            id: components["schemas"]["Uuid"];
            name: string;
            phone_e164: string;
            /** @enum {string} */
            role: "patrol" | "gate";
        };
        /**
         * OfficerCreate
         * @description Register an officer.
         * @example {
         *       "name": "Petugas Gerbang",
         *       "phone_e164": "+620000000001",
         *       "role": "gate"
         *     }
         */
        OfficerCreate: {
            name: components["schemas"]["Officer"]["name"];
            phone_e164: components["schemas"]["Officer"]["phone_e164"];
            role: components["schemas"]["Officer"]["role"];
        };
        /**
         * OfficerList
         * @description One page of Officer items.
         * @example {
         *       "data": [
         *         {
         *           "id": "c2a1b0d9-e8f7-4a6b-9c5d-4e3f2a1b0c9d",
         *           "name": "Petugas Contoh",
         *           "phone_e164": "+620000000000",
         *           "role": "patrol"
         *         }
         *       ],
         *       "page": {
         *         "next_cursor": null,
         *         "limit": 50
         *       }
         *     }
         */
        OfficerList: {
            data: components["schemas"]["Officer"][];
            page: components["schemas"]["PageInfo"];
        };
        /**
         * OfficerNotificationDetail
         * @description What an officer sees from a signed action link. `photo_url` is a short-lived signed URL, null once the incident is closed or when there is no photo.
         * @example {
         *       "notification": {
         *         "id": "3b9e6c1d-8a2f-4d7e-b5c4-0f1e2d3c4b5a",
         *         "incident_id": "7d4f2a3e-1c5b-4e8a-9f0d-2b6c8e1a4d57",
         *         "officer_id": "c2a1b0d9-e8f7-4a6b-9c5d-4e3f2a1b0c9d",
         *         "channel": "telegram",
         *         "sent_at": "2026-12-06T02:13:15Z",
         *         "delivered_at": "2026-12-06T02:13:17Z",
         *         "acknowledged_at": null,
         *         "resolved_at": null
         *       },
         *       "incident": {
         *         "id": "7d4f2a3e-1c5b-4e8a-9f0d-2b6c8e1a4d57",
         *         "type": "outside_marking",
         *         "lot_id": "labtek-5",
         *         "block_id": "labtek-5-b1",
         *         "started_at": "2026-12-06T02:10:12Z",
         *         "confirmed_at": "2026-12-06T02:13:12Z",
         *         "status": "open",
         *         "photo_ref": "photos/7d4f2a3e.jpg",
         *         "event_id": null
         *       },
         *       "lot": {
         *         "id": "labtek-5",
         *         "name": "Labtek V",
         *         "kind": "faculty_lot",
         *         "location": {
         *           "lat": -6.8907,
         *           "lng": 107.6101
         *         },
         *         "capacity_official": 40,
         *         "is_active": true
         *       },
         *       "block_name": "Blok 1 (utara)",
         *       "photo_url": "https://api.markisha.local/photos/7d4f2a3e.jpg?sig=PLACEHOLDER&exp=1765000000",
         *       "photo_url_expires_at": "2026-12-06T02:28:15Z"
         *     }
         */
        OfficerNotificationDetail: {
            notification: components["schemas"]["Notification"];
            incident: components["schemas"]["Incident"];
            lot: components["schemas"]["Lot"];
            block_name: string | null;
            photo_url: string | null;
            photo_url_expires_at: components["schemas"]["Timestamp"] | null;
        };
        /**
         * OfficerPatch
         * @description Partial update of an officer.
         * @example {
         *       "role": "gate"
         *     }
         */
        OfficerPatch: {
            name?: components["schemas"]["Officer"]["name"];
            phone_e164?: components["schemas"]["Officer"]["phone_e164"];
            role?: components["schemas"]["Officer"]["role"];
        };
        /**
         * PeriodicReport
         * @description Periodic report for leadership (F-11).
         * @example {
         *       "from": "2026-11-08T00:00:00Z",
         *       "to": "2026-12-06T00:00:00Z",
         *       "generated_at": "2026-12-06T01:00:00Z",
         *       "lots": [
         *         {
         *           "lot_id": "labtek-5",
         *           "avg_occupancy_pct": 68.3,
         *           "peak_hour": 9,
         *           "violation_count": 7
         *         }
         *       ],
         *       "mean_stddev_occupancy_pct": 18.9,
         *       "response_times": {
         *         "incident_count": 12,
         *         "k1_median_ack_seconds": 240,
         *         "k5_median_resolve_seconds": 600,
         *         "k10_median_gate_ack_seconds": null
         *       }
         *     }
         */
        PeriodicReport: {
            from: components["schemas"]["Timestamp"];
            to: components["schemas"]["Timestamp"];
            generated_at: components["schemas"]["Timestamp"];
            lots: {
                lot_id: components["schemas"]["LotId"];
                avg_occupancy_pct: number | null;
                peak_hour: number | null;
                violation_count: number;
            }[];
            mean_stddev_occupancy_pct: number | null;
            response_times: components["schemas"]["ResponseTimeStats"];
        };
        /**
         * Prediction
         * @description Predicted free slots on arrival (F-12, L3). `method` states whether the historical baseline or a model produced it.
         * @example {
         *       "lot_id": "labtek-5",
         *       "eta_minutes": 10,
         *       "predicted_free": 6,
         *       "method": "baseline",
         *       "generated_at": "2026-12-06T02:15:00Z"
         *     }
         */
        Prediction: {
            lot_id: components["schemas"]["LotId"];
            eta_minutes: number;
            predicted_free: number;
            /** @enum {string} */
            method: "baseline" | "model";
            generated_at: components["schemas"]["Timestamp"];
        };
        /**
         * PublicEvent
         * @description Event as shown on the public calendar (no creator).
         * @example {
         *       "id": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
         *       "name": "Wisuda Oktober",
         *       "starts_at": "2026-12-12T01:00:00Z",
         *       "ends_at": "2026-12-12T07:00:00Z",
         *       "affected_lot_ids": [
         *         "aula-timur",
         *         "aula-barat"
         *       ],
         *       "alternatives": [
         *         {
         *           "lot_id": "labtek-8"
         *         },
         *         {
         *           "label": "Sabuga",
         *           "note": "Di luar area kajian; jalan kaki ±10 menit."
         *         }
         *       ],
         *       "announce_from": "2026-12-09T01:00:00Z"
         *     }
         */
        PublicEvent: {
            id: components["schemas"]["Event"]["id"];
            name: components["schemas"]["Event"]["name"];
            starts_at: components["schemas"]["Event"]["starts_at"];
            ends_at: components["schemas"]["Event"]["ends_at"];
            affected_lot_ids: components["schemas"]["Event"]["affected_lot_ids"];
            alternatives: components["schemas"]["Event"]["alternatives"];
            announce_from: components["schemas"]["Event"]["announce_from"];
        };
        /**
         * PublicEventList
         * @description One page of PublicEvent items.
         * @example {
         *       "data": [
         *         {
         *           "id": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
         *           "name": "Wisuda Oktober",
         *           "starts_at": "2026-12-12T01:00:00Z",
         *           "ends_at": "2026-12-12T07:00:00Z",
         *           "affected_lot_ids": [
         *             "aula-timur",
         *             "aula-barat"
         *           ],
         *           "alternatives": [
         *             {
         *               "lot_id": "labtek-8"
         *             },
         *             {
         *               "label": "Sabuga",
         *               "note": "Di luar area kajian; jalan kaki ±10 menit."
         *             }
         *           ],
         *           "announce_from": "2026-12-09T01:00:00Z"
         *         }
         *       ],
         *       "page": {
         *         "next_cursor": null,
         *         "limit": 50
         *       }
         *     }
         */
        PublicEventList: {
            data: components["schemas"]["PublicEvent"][];
            page: components["schemas"]["PageInfo"];
        };
        /**
         * ResponseTimeStats
         * @description K1: median(`acknowledged_at` - `Incident.started_at`). K5: median(`resolved_at` - `acknowledged_at`). K10: median gate-officer acknowledgement of `event_early_warning`. Null when there is no data.
         * @example {
         *       "incident_count": 12,
         *       "k1_median_ack_seconds": 240,
         *       "k5_median_resolve_seconds": 600,
         *       "k10_median_gate_ack_seconds": null
         *     }
         */
        ResponseTimeStats: {
            incident_count: number;
            k1_median_ack_seconds: number | null;
            k5_median_resolve_seconds: number | null;
            k10_median_gate_ack_seconds: number | null;
        };
        /**
         * ResponseTimesReport
         * @description Officer response times overall and per lot.
         * @example {
         *       "from": "2026-11-08T00:00:00Z",
         *       "to": "2026-12-06T00:00:00Z",
         *       "overall": {
         *         "incident_count": 12,
         *         "k1_median_ack_seconds": 240,
         *         "k5_median_resolve_seconds": 600,
         *         "k10_median_gate_ack_seconds": null
         *       },
         *       "by_lot": [
         *         {
         *           "lot_id": "labtek-5",
         *           "stats": {
         *             "incident_count": 12,
         *             "k1_median_ack_seconds": 240,
         *             "k5_median_resolve_seconds": 600,
         *             "k10_median_gate_ack_seconds": null
         *           }
         *         }
         *       ]
         *     }
         */
        ResponseTimesReport: {
            from: components["schemas"]["Timestamp"];
            to: components["schemas"]["Timestamp"];
            overall: components["schemas"]["ResponseTimeStats"];
            by_lot: {
                lot_id: components["schemas"]["LotId"];
                stats: components["schemas"]["ResponseTimeStats"];
            }[];
        };
        /**
         * ShiftAssignment
         * @description An officer on duty for a set of lots during a time range. Notifications route to officers on duty for the lot.
         * @example {
         *       "id": "5e6f7a8b-9c0d-4e1f-a2b3-c4d5e6f7a8b9",
         *       "officer_id": "c2a1b0d9-e8f7-4a6b-9c5d-4e3f2a1b0c9d",
         *       "lot_ids": [
         *         "labtek-5",
         *         "labtek-8"
         *       ],
         *       "starts_at": "2026-12-06T00:00:00Z",
         *       "ends_at": "2026-12-06T08:00:00Z"
         *     }
         */
        ShiftAssignment: {
            id: components["schemas"]["Uuid"];
            officer_id: components["schemas"]["Uuid"];
            lot_ids: components["schemas"]["LotId"][];
            starts_at: components["schemas"]["Timestamp"];
            ends_at: components["schemas"]["Timestamp"];
        };
        /**
         * ShiftAssignmentCreate
         * @description Create a shift assignment.
         * @example {
         *       "officer_id": "c2a1b0d9-e8f7-4a6b-9c5d-4e3f2a1b0c9d",
         *       "lot_ids": [
         *         "aula-timur"
         *       ],
         *       "starts_at": "2026-12-06T08:00:00Z",
         *       "ends_at": "2026-12-06T16:00:00Z"
         *     }
         */
        ShiftAssignmentCreate: {
            officer_id: components["schemas"]["ShiftAssignment"]["officer_id"];
            lot_ids: components["schemas"]["ShiftAssignment"]["lot_ids"];
            starts_at: components["schemas"]["ShiftAssignment"]["starts_at"];
            ends_at: components["schemas"]["ShiftAssignment"]["ends_at"];
        };
        /**
         * ShiftAssignmentList
         * @description One page of ShiftAssignment items.
         * @example {
         *       "data": [
         *         {
         *           "id": "5e6f7a8b-9c0d-4e1f-a2b3-c4d5e6f7a8b9",
         *           "officer_id": "c2a1b0d9-e8f7-4a6b-9c5d-4e3f2a1b0c9d",
         *           "lot_ids": [
         *             "labtek-5",
         *             "labtek-8"
         *           ],
         *           "starts_at": "2026-12-06T00:00:00Z",
         *           "ends_at": "2026-12-06T08:00:00Z"
         *         }
         *       ],
         *       "page": {
         *         "next_cursor": null,
         *         "limit": 50
         *       }
         *     }
         */
        ShiftAssignmentList: {
            data: components["schemas"]["ShiftAssignment"][];
            page: components["schemas"]["PageInfo"];
        };
        /**
         * ShiftAssignmentPatch
         * @description Partial update of a shift assignment.
         * @example {
         *       "ends_at": "2026-12-06T09:00:00Z"
         *     }
         */
        ShiftAssignmentPatch: {
            officer_id?: components["schemas"]["ShiftAssignment"]["officer_id"];
            lot_ids?: components["schemas"]["ShiftAssignment"]["lot_ids"];
            starts_at?: components["schemas"]["ShiftAssignment"]["starts_at"];
            ends_at?: components["schemas"]["ShiftAssignment"]["ends_at"];
        };
        /**
         * Slot
         * @description Parking slot drawn as a polygon on its block's camera frame.
         * @example {
         *       "id": "labtek-5-b1-a01",
         *       "block_id": "labtek-5-b1",
         *       "code": "A01",
         *       "polygon": [
         *         [
         *           120,
         *           340
         *         ],
         *         [
         *           260,
         *           340
         *         ],
         *         [
         *           270,
         *           520
         *         ],
         *         [
         *           110,
         *           520
         *         ]
         *       ],
         *       "is_reserved": false,
         *       "reserved_label": null
         *     }
         */
        Slot: {
            id: components["schemas"]["Slug"];
            block_id: components["schemas"]["Slug"];
            code: string;
            polygon: components["schemas"]["Polygon"];
            is_reserved: boolean;
            reserved_label: string | null;
        };
        /**
         * SlotInput
         * @description One slot in a bulk replace; `block_id` comes from the path.
         * @example {
         *       "id": "labtek-5-b1-a02",
         *       "code": "A02",
         *       "polygon": [
         *         [
         *           270,
         *           340
         *         ],
         *         [
         *           410,
         *           340
         *         ],
         *         [
         *           420,
         *           520
         *         ],
         *         [
         *           280,
         *           520
         *         ]
         *       ],
         *       "is_reserved": true,
         *       "reserved_label": "Wakil Dekan"
         *     }
         */
        SlotInput: {
            id: components["schemas"]["Slot"]["id"];
            code: components["schemas"]["Slot"]["code"];
            polygon: components["schemas"]["Slot"]["polygon"];
            is_reserved: components["schemas"]["Slot"]["is_reserved"];
            reserved_label?: components["schemas"]["Slot"]["reserved_label"];
        };
        /**
         * SlotList
         * @description All slots of one block (not paginated: the set is edited and replaced as a whole).
         * @example {
         *       "data": [
         *         {
         *           "id": "labtek-5-b1-a01",
         *           "block_id": "labtek-5-b1",
         *           "code": "A01",
         *           "polygon": [
         *             [
         *               120,
         *               340
         *             ],
         *             [
         *               260,
         *               340
         *             ],
         *             [
         *               270,
         *               520
         *             ],
         *             [
         *               110,
         *               520
         *             ]
         *           ],
         *           "is_reserved": false,
         *           "reserved_label": null
         *         }
         *       ]
         *     }
         */
        SlotList: {
            data: components["schemas"]["Slot"][];
        };
        /**
         * SlotReplaceRequest
         * @description Replaces every slot polygon of a block in one write.
         * @example {
         *       "slots": [
         *         {
         *           "id": "labtek-5-b1-a01",
         *           "code": "A01",
         *           "polygon": [
         *             [
         *               120,
         *               340
         *             ],
         *             [
         *               260,
         *               340
         *             ],
         *             [
         *               270,
         *               520
         *             ],
         *             [
         *               110,
         *               520
         *             ]
         *           ],
         *           "is_reserved": false
         *         }
         *       ]
         *     }
         */
        SlotReplaceRequest: {
            slots: components["schemas"]["SlotInput"][];
        };
        /**
         * Thresholds
         * @description Configurable business-rule parameters (PRD §6). Defaults are the report's proposals.
         * @example {
         *       "slot_overlap_threshold": 0.5,
         *       "slot_debounce_seconds": 10,
         *       "violation_minutes": 3,
         *       "stale_after_seconds": 120,
         *       "event_warning_pct": 90,
         *       "event_warning_cooldown_minutes": 15,
         *       "event_announce_days_before": 3,
         *       "event_mode_lead_minutes": 120,
         *       "review_period_days": 28,
         *       "camera_heartbeat_seconds": 15
         *     }
         */
        Thresholds: {
            /**
             * @description RB-03: minimum bbox/polygon overlap ratio for a slot to count as occupied.
             * @default 0.5
             */
            slot_overlap_threshold: number;
            /**
             * @description RB-04: a slot change must hold this long before it is published.
             * @default 10
             */
            slot_debounce_seconds: number;
            /**
             * @description RB-06: an unmatched car becomes a violation after this many minutes.
             * @default 3
             */
            violation_minutes: number;
            /**
             * @description RB-07: data older than this is shown as unavailable.
             * @default 120
             */
            stale_after_seconds: number;
            /**
             * @description RB-14: event-pocket occupancy that triggers the early warning.
             * @default 90
             */
            event_warning_pct: number;
            /**
             * @description RB-15: at most one early warning per pocket per this many minutes.
             * @default 15
             */
            event_warning_cooldown_minutes: number;
            /**
             * @description RB-12: events are announced this many days ahead.
             * @default 3
             */
            event_announce_days_before: number;
            /**
             * @description §5.3: event mode starts this many minutes before the event.
             * @default 120
             */
            event_mode_lead_minutes: number;
            /**
             * @description §5.2 Modul C: default dashboard review period.
             * @default 28
             */
            review_period_days: number;
            /**
             * @description Implementation decision: detector heartbeat interval; must stay well below `stale_after_seconds`.
             * @default 15
             */
            camera_heartbeat_seconds: number;
        };
        /**
         * CameraConfig
         * @description Slot polygons and detector thresholds for one camera.
         * @example {
         *       "camera_id": "cam-labtek-5-b1",
         *       "block_id": "labtek-5-b1",
         *       "lot_id": "labtek-5",
         *       "updated_at": "2026-12-01T00:00:00Z",
         *       "slots": [
         *         {
         *           "slot_id": "labtek-5-b1-a01",
         *           "code": "A01",
         *           "polygon": [
         *             [
         *               120,
         *               340
         *             ],
         *             [
         *               260,
         *               340
         *             ],
         *             [
         *               270,
         *               520
         *             ],
         *             [
         *               110,
         *               520
         *             ]
         *           ],
         *           "is_reserved": false
         *         }
         *       ],
         *       "thresholds": {
         *         "slot_overlap_threshold": 0.5,
         *         "slot_debounce_seconds": 10,
         *         "violation_minutes": 3,
         *         "camera_heartbeat_seconds": 15
         *       }
         *     }
         */
        CameraConfig: {
            camera_id: components["schemas"]["Slug"];
            block_id: components["schemas"]["Slug"];
            lot_id: components["schemas"]["LotId"];
            updated_at: components["schemas"]["Timestamp"];
            slots: {
                slot_id: components["schemas"]["Slug"];
                code: components["schemas"]["Slot"]["code"];
                polygon: components["schemas"]["Polygon"];
                is_reserved: boolean;
            }[];
            thresholds: {
                slot_overlap_threshold: components["schemas"]["Thresholds"]["slot_overlap_threshold"];
                slot_debounce_seconds: components["schemas"]["Thresholds"]["slot_debounce_seconds"];
                violation_minutes: components["schemas"]["Thresholds"]["violation_minutes"];
                camera_heartbeat_seconds: components["schemas"]["Thresholds"]["camera_heartbeat_seconds"];
            };
        };
        /**
         * IngestAck
         * @description Ingest receipt. `duplicate` is true when the same idempotency key was already stored.
         * @example {
         *       "received_at": "2026-12-06T02:15:00Z",
         *       "duplicate": false,
         *       "incident_id": null
         *     }
         */
        IngestAck: {
            received_at: components["schemas"]["Timestamp"];
            duplicate: boolean;
            incident_id: components["schemas"]["Uuid"] | null;
        };
        /**
         * SlotObservationBatch
         * @description Debounced slot states plus cars that match no slot, from one camera. Also the camera heartbeat (arrays may be empty). Idempotent on `observation_id` (N-09).
         * @example {
         *       "observation_id": "1f2e3d4c-5b6a-4978-8695-a4b3c2d1e0f9",
         *       "camera_id": "cam-labtek-5-b1",
         *       "observed_at": "2026-12-06T02:15:00Z",
         *       "slots": [
         *         {
         *           "slot_id": "labtek-5-b1-a01",
         *           "occupied": true,
         *           "confidence": 0.93
         *         },
         *         {
         *           "slot_id": "labtek-5-b1-a02",
         *           "occupied": false,
         *           "confidence": 0.88
         *         }
         *       ],
         *       "unmatched_tracks": [
         *         {
         *           "track_id": "trk-0042",
         *           "first_seen_at": "2026-12-06T02:13:40Z",
         *           "bbox": {
         *             "x": 412,
         *             "y": 280,
         *             "width": 180,
         *             "height": 96
         *           },
         *           "confidence": 0.81
         *         }
         *       ]
         *     }
         */
        SlotObservationBatch: {
            observation_id: components["schemas"]["Uuid"];
            camera_id: components["schemas"]["Slug"];
            observed_at: components["schemas"]["Timestamp"];
            slots: {
                slot_id: components["schemas"]["Slug"];
                occupied: boolean;
                confidence: number;
            }[];
            unmatched_tracks: {
                track_id: string;
                first_seen_at: components["schemas"]["Timestamp"];
                bbox: components["schemas"]["BoundingBox"];
                confidence: number;
            }[];
        };
        /**
         * ViolationReport
         * @description Car outside the markings for longer than `violation_minutes` (F-02). Sent as the `metadata` part next to a JPEG `photo`. Idempotent on (`camera_id`, `track_id`, `started_at`).
         * @example {
         *       "track_id": "trk-0042",
         *       "block_id": "labtek-5-b1",
         *       "started_at": "2026-12-06T02:10:12Z",
         *       "confirmed_at": "2026-12-06T02:13:12Z",
         *       "bbox": {
         *         "x": 412,
         *         "y": 280,
         *         "width": 180,
         *         "height": 96
         *       },
         *       "confidence": 0.81
         *     }
         */
        ViolationReport: {
            track_id: string;
            block_id: components["schemas"]["Slug"];
            started_at: components["schemas"]["Timestamp"];
            confirmed_at: components["schemas"]["Timestamp"];
            bbox: components["schemas"]["BoundingBox"];
            confidence: number;
        };
        /**
         * EventModeUpdated
         * @description SSE `event_mode.updated`: announced/active events or their alternatives changed.
         * @example {
         *       "type": "event_mode.updated",
         *       "emitted_at": "2026-12-06T02:15:00Z",
         *       "data": {
         *         "generated_at": "2026-12-06T02:15:00Z",
         *         "events": []
         *       }
         *     }
         */
        EventModeUpdated: {
            /** @constant */
            type: "event_mode.updated";
            emitted_at: components["schemas"]["Timestamp"];
            data: components["schemas"]["EventMode"];
        };
        /**
         * LotSnapshotUpdated
         * @description SSE `lot.snapshot.updated`: a lot's derived status changed.
         * @example {
         *       "type": "lot.snapshot.updated",
         *       "emitted_at": "2026-12-06T02:15:00Z",
         *       "data": {
         *         "lot_id": "labtek-5",
         *         "name": "Labtek V",
         *         "kind": "faculty_lot",
         *         "total_slots": 38,
         *         "occupied": 25,
         *         "free": 13,
         *         "occupancy_pct": 65.8,
         *         "status": "yellow",
         *         "updated_at": "2026-12-06T02:15:00Z",
         *         "is_stale": false,
         *         "is_partial": true,
         *         "blocks": [
         *           {
         *             "block_id": "labtek-5-b1",
         *             "name": "Blok 1 (utara)",
         *             "total_slots": 20,
         *             "occupied": 14,
         *             "free": 6,
         *             "status": "yellow",
         *             "updated_at": "2026-12-06T02:15:00Z",
         *             "is_stale": false
         *           },
         *           {
         *             "block_id": "labtek-5-b2",
         *             "name": "Blok 2 (selatan)",
         *             "total_slots": 18,
         *             "occupied": null,
         *             "free": null,
         *             "status": "unavailable",
         *             "updated_at": "2026-12-06T02:11:40Z",
         *             "is_stale": true
         *           }
         *         ]
         *       }
         *     }
         */
        LotSnapshotUpdated: {
            /** @constant */
            type: "lot.snapshot.updated";
            emitted_at: components["schemas"]["Timestamp"];
            data: components["schemas"]["LotSnapshot"];
        };
        /**
         * TelegramOutbound
         * @description Payload handed to the Telegram bot adapter. `notification_id` lets the adapter report delivery. A `violation` must carry `photo_url` (F-05).
         * @example {
         *       "notification_id": "3b9e6c1d-8a2f-4d7e-b5c4-0f1e2d3c4b5a",
         *       "kind": "violation",
         *       "recipient_officer_id": "c2a1b0d9-e8f7-4a6b-9c5d-4e3f2a1b0c9d",
         *       "chat_id": "-100200300400",
         *       "text": "Mobil di luar marka: Labtek V, Blok 1 (utara), sejak 09.10 WIB.",
         *       "photo_url": "https://api.markisha.local/api/v1/officer/photos/7d4f2a3e-1c5b-4e8a-9f0d-2b6c8e1a4d57?token=PLACEHOLDER",
         *       "action_links": {
         *         "acknowledge": "https://api.markisha.local/api/v1/officer/notifications/3b9e6c1d/acknowledge?token=PLACEHOLDER",
         *         "resolve": "https://api.markisha.local/api/v1/officer/notifications/3b9e6c1d/resolve?token=PLACEHOLDER"
         *       }
         *     }
         */
        TelegramOutbound: {
            notification_id: components["schemas"]["Uuid"];
            /** @enum {string} */
            kind: "violation" | "lot_full" | "event_early_warning";
            recipient_officer_id: components["schemas"]["Uuid"];
            /** @description Telegram chat ID of the recipient officer (negative for groups). */
            chat_id: string;
            text: string;
            /** @description Short-lived signed URL the bot can pass to Telegram `sendPhoto`. */
            photo_url?: string | null;
            action_links: {
                /** Format: uri */
                acknowledge: string;
                /** Format: uri */
                resolve?: string;
            };
        };
    };
    responses: {
        /** @description Malformed request (bad JSON, query parameter or path parameter). */
        BadRequest: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "about:blank",
                 *       "title": "Bad Request",
                 *       "status": 400,
                 *       "detail": "Query parameter 'limit' must be between 1 and 200."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description Missing, invalid or expired credentials. */
        Unauthorized: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "about:blank",
                 *       "title": "Unauthorized",
                 *       "status": 401,
                 *       "detail": "Token expired."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description Authenticated but not allowed (role, camera scope, or used action link). */
        Forbidden: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "about:blank",
                 *       "title": "Forbidden",
                 *       "status": 403,
                 *       "detail": "Role 'leadership' may not change configuration."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description Resource does not exist. */
        NotFound: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "about:blank",
                 *       "title": "Not Found",
                 *       "status": 404,
                 *       "detail": "Lot 'labtek-99' does not exist.",
                 *       "instance": "/api/v1/public/lots/labtek-99"
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description Conflicts with current state (duplicate id, invalid status transition, idempotency key reused with a different body). */
        Conflict: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "about:blank",
                 *       "title": "Conflict",
                 *       "status": 409,
                 *       "detail": "Notification must be acknowledged before it is resolved."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
        /** @description Well-formed body that breaks a contract or business rule. */
        UnprocessableEntity: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                /**
                 * @example {
                 *       "type": "about:blank",
                 *       "title": "Unprocessable Content",
                 *       "status": 422,
                 *       "detail": "Events must be registered at least 3 days ahead (RB-12)."
                 *     }
                 */
                "application/problem+json": components["schemas"]["Problem"];
            };
        };
    };
    parameters: {
        /** @description Opaque cursor from `page.next_cursor` of the previous page. */
        Cursor: string;
        /** @description Page size. */
        Limit: number;
        /** @description Inclusive range start (UTC). */
        From: components["schemas"]["Timestamp"];
        /** @description Exclusive range end (UTC). */
        To: components["schemas"]["Timestamp"];
        LotIdPath: components["schemas"]["LotId"];
        BlockIdPath: components["schemas"]["Slug"];
        CameraIdPath: components["schemas"]["Slug"];
        DisplayIdPath: components["schemas"]["Slug"];
        EventIdPath: components["schemas"]["Uuid"];
        OfficerIdPath: components["schemas"]["Uuid"];
        ShiftIdPath: components["schemas"]["Uuid"];
        NotificationIdPath: components["schemas"]["Uuid"];
    };
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    getHealth: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Service is up. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Health"];
                };
            };
        };
    };
    listPublicLots: {
        parameters: {
            query?: {
                /** @description Opaque cursor from `page.next_cursor` of the previous page. */
                cursor?: components["parameters"]["Cursor"];
                /** @description Page size. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One page of lot snapshots. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LotSnapshotList"];
                };
            };
            400: components["responses"]["BadRequest"];
        };
    };
    getPublicLot: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lot_id: components["parameters"]["LotIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Lot snapshot. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LotSnapshot"];
                };
            };
            404: components["responses"]["NotFound"];
        };
    };
    getLotPrediction: {
        parameters: {
            query: {
                /** @description Minutes until arrival. */
                eta_minutes: number;
            };
            header?: never;
            path: {
                lot_id: components["parameters"]["LotIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Prediction. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Prediction"];
                };
            };
            400: components["responses"]["BadRequest"];
            404: components["responses"]["NotFound"];
        };
    };
    getLotForecast: {
        parameters: {
            query?: {
                /** @description Jakarta calendar date (YYYY-MM-DD). Defaults to today. Allowed from today to 7 days ahead. */
                date?: string;
            };
            header?: never;
            path: {
                lot_id: components["parameters"]["LotIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Hourly forecast. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Forecast"];
                };
            };
            400: components["responses"]["BadRequest"];
            404: components["responses"]["NotFound"];
        };
    };
    listPublicEvents: {
        parameters: {
            query?: {
                /** @description Inclusive range start (UTC). */
                from?: components["parameters"]["From"];
                /** @description Exclusive range end (UTC). */
                to?: components["parameters"]["To"];
                /** @description Opaque cursor from `page.next_cursor` of the previous page. */
                cursor?: components["parameters"]["Cursor"];
                /** @description Page size. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One page of events. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicEventList"];
                };
            };
            400: components["responses"]["BadRequest"];
        };
    };
    getEventMode: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Current event mode. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EventMode"];
                };
            };
        };
    };
    getDisplayPayload: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                display_id: components["parameters"]["DisplayIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Display payload. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DisplayPayload"];
                };
            };
            404: components["responses"]["NotFound"];
        };
    };
    streamPublicUpdates: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Open event stream. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    /**
                     * @example event: lot.snapshot.updated
                     *     data: {"type":"lot.snapshot.updated","emitted_at":"2026-12-06T02:15:00Z","data":{"lot_id":"labtek-5","name":"Labtek V","kind":"faculty_lot","total_slots":38,"occupied":25,"free":13,"occupancy_pct":65.8,"status":"yellow","updated_at":"2026-12-06T02:15:00Z","is_stale":false,"is_partial":false,"blocks":[]}}
                     */
                    "text/event-stream": string;
                };
            };
        };
    };
    getCameraConfig: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                camera_id: components["parameters"]["CameraIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Camera configuration. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CameraConfig"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    ingestObservations: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                camera_id: components["parameters"]["CameraIdPath"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SlotObservationBatch"];
            };
        };
        responses: {
            /** @description Batch stored, or already stored. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IngestAck"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    ingestViolation: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                camera_id: components["parameters"]["CameraIdPath"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": {
                    metadata: components["schemas"]["ViolationReport"];
                    /** @description JPEG of the block area. */
                    photo: string;
                };
            };
        };
        responses: {
            /** @description Violation stored (or already stored); `incident_id` is set. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IngestAck"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    getOfficerNotification: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                notification_id: components["parameters"]["NotificationIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Notification detail. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OfficerNotificationDetail"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    acknowledgeNotification: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                notification_id: components["parameters"]["NotificationIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Updated notification. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Notification"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
        };
    };
    resolveNotification: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                notification_id: components["parameters"]["NotificationIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Updated notification. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Notification"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
        };
    };
    login: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LoginRequest"];
            };
        };
        responses: {
            /** @description Access token. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LoginResponse"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    listLots: {
        parameters: {
            query?: {
                /** @description Opaque cursor from `page.next_cursor` of the previous page. */
                cursor?: components["parameters"]["Cursor"];
                /** @description Page size. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One page of lots. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LotList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    createLot: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Lot"];
            };
        };
        responses: {
            /** @description Lot created. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Lot"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            409: components["responses"]["Conflict"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    getLot: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lot_id: components["parameters"]["LotIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Lot. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Lot"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    deleteLot: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lot_id: components["parameters"]["LotIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Deleted. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
        };
    };
    updateLot: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lot_id: components["parameters"]["LotIdPath"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LotPatch"];
            };
        };
        responses: {
            /** @description Updated lot. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Lot"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    listBlocks: {
        parameters: {
            query?: {
                /** @description Opaque cursor from `page.next_cursor` of the previous page. */
                cursor?: components["parameters"]["Cursor"];
                /** @description Page size. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path: {
                lot_id: components["parameters"]["LotIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One page of blocks. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BlockList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    createBlock: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                lot_id: components["parameters"]["LotIdPath"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BlockCreate"];
            };
        };
        responses: {
            /** @description Block created. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Block"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    deleteBlock: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                block_id: components["parameters"]["BlockIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Deleted. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
        };
    };
    updateBlock: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                block_id: components["parameters"]["BlockIdPath"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["BlockPatch"];
            };
        };
        responses: {
            /** @description Updated block. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Block"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    listSlots: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                block_id: components["parameters"]["BlockIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description All slots of the block. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SlotList"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    replaceSlots: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                block_id: components["parameters"]["BlockIdPath"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SlotReplaceRequest"];
            };
        };
        responses: {
            /** @description The new slot set. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SlotList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    listCameras: {
        parameters: {
            query?: {
                /** @description Opaque cursor from `page.next_cursor` of the previous page. */
                cursor?: components["parameters"]["Cursor"];
                /** @description Page size. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One page of cameras. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CameraList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    createCamera: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CameraCreate"];
            };
        };
        responses: {
            /** @description Camera registered. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Camera"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            409: components["responses"]["Conflict"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    updateCamera: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                camera_id: components["parameters"]["CameraIdPath"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CameraPatch"];
            };
        };
        responses: {
            /** @description Updated camera. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Camera"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    getThresholds: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Current thresholds. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Thresholds"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    replaceThresholds: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Thresholds"];
            };
        };
        responses: {
            /** @description Stored thresholds. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Thresholds"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    listEvents: {
        parameters: {
            query?: {
                /** @description Inclusive range start (UTC). */
                from?: components["parameters"]["From"];
                /** @description Exclusive range end (UTC). */
                to?: components["parameters"]["To"];
                /** @description Opaque cursor from `page.next_cursor` of the previous page. */
                cursor?: components["parameters"]["Cursor"];
                /** @description Page size. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One page of events. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EventList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    createEvent: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["EventCreate"];
            };
        };
        responses: {
            /** @description Event created. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Event"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    getEvent: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                event_id: components["parameters"]["EventIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Event. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Event"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    deleteEvent: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                event_id: components["parameters"]["EventIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Deleted. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    updateEvent: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                event_id: components["parameters"]["EventIdPath"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["EventPatch"];
            };
        };
        responses: {
            /** @description Updated event. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Event"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    listOfficers: {
        parameters: {
            query?: {
                /** @description Opaque cursor from `page.next_cursor` of the previous page. */
                cursor?: components["parameters"]["Cursor"];
                /** @description Page size. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One page of officers. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OfficerList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    createOfficer: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OfficerCreate"];
            };
        };
        responses: {
            /** @description Officer registered. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Officer"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            409: components["responses"]["Conflict"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    deleteOfficer: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                officer_id: components["parameters"]["OfficerIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Deleted. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
        };
    };
    updateOfficer: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                officer_id: components["parameters"]["OfficerIdPath"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OfficerPatch"];
            };
        };
        responses: {
            /** @description Updated officer. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Officer"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    listShifts: {
        parameters: {
            query?: {
                /** @description Inclusive range start (UTC). */
                from?: components["parameters"]["From"];
                /** @description Exclusive range end (UTC). */
                to?: components["parameters"]["To"];
                /** @description Opaque cursor from `page.next_cursor` of the previous page. */
                cursor?: components["parameters"]["Cursor"];
                /** @description Page size. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One page of shift assignments. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ShiftAssignmentList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    createShift: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ShiftAssignmentCreate"];
            };
        };
        responses: {
            /** @description Shift assignment created. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ShiftAssignment"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    deleteShift: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                shift_id: components["parameters"]["ShiftIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Deleted. */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    updateShift: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                shift_id: components["parameters"]["ShiftIdPath"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ShiftAssignmentPatch"];
            };
        };
        responses: {
            /** @description Updated shift assignment. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ShiftAssignment"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    listIncidents: {
        parameters: {
            query?: {
                status?: components["schemas"]["IncidentStatus"];
                type?: components["schemas"]["IncidentType"];
                lot_id?: components["schemas"]["LotId"];
                /** @description Inclusive range start (UTC). */
                from?: components["parameters"]["From"];
                /** @description Exclusive range end (UTC). */
                to?: components["parameters"]["To"];
                /** @description Opaque cursor from `page.next_cursor` of the previous page. */
                cursor?: components["parameters"]["Cursor"];
                /** @description Page size. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One page of incidents, newest first. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IncidentList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    getOccupancyAnalytics: {
        parameters: {
            query?: {
                lot_id?: components["schemas"]["LotId"];
                /** @description Inclusive range start (UTC). */
                from?: components["parameters"]["From"];
                /** @description Exclusive range end (UTC). */
                to?: components["parameters"]["To"];
                granularity?: "hour" | "day";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Occupancy series. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OccupancySeries"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
        };
    };
    getImbalanceAnalytics: {
        parameters: {
            query?: {
                /** @description Inclusive range start (UTC). */
                from?: components["parameters"]["From"];
                /** @description Exclusive range end (UTC). */
                to?: components["parameters"]["To"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Imbalance report. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ImbalanceReport"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    getResponseTimeAnalytics: {
        parameters: {
            query?: {
                /** @description Inclusive range start (UTC). */
                from?: components["parameters"]["From"];
                /** @description Exclusive range end (UTC). */
                to?: components["parameters"]["To"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Response-time report. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ResponseTimesReport"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    getEventReport: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                event_id: components["parameters"]["EventIdPath"];
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Event report. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EventReport"];
                };
            };
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            409: components["responses"]["Conflict"];
        };
    };
    getPeriodicReport: {
        parameters: {
            query?: {
                /** @description Inclusive range start (UTC). */
                from?: components["parameters"]["From"];
                /** @description Exclusive range end (UTC). */
                to?: components["parameters"]["To"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Periodic report. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PeriodicReport"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    listDisplays: {
        parameters: {
            query?: {
                /** @description Opaque cursor from `page.next_cursor` of the previous page. */
                cursor?: components["parameters"]["Cursor"];
                /** @description Page size. */
                limit?: components["parameters"]["Limit"];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description One page of displays. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DisplayList"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
        };
    };
    createDisplay: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Display"];
            };
        };
        responses: {
            /** @description Display created. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Display"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            409: components["responses"]["Conflict"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
    updateDisplay: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                display_id: components["parameters"]["DisplayIdPath"];
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DisplayPatch"];
            };
        };
        responses: {
            /** @description Updated display. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Display"];
                };
            };
            400: components["responses"]["BadRequest"];
            401: components["responses"]["Unauthorized"];
            403: components["responses"]["Forbidden"];
            404: components["responses"]["NotFound"];
            422: components["responses"]["UnprocessableEntity"];
        };
    };
}

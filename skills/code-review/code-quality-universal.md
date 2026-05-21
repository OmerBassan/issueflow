# Universal Code Quality Anti-Patterns

> A language-agnostic guide to code quality anti-patterns, covering core topics such as code reuse, leaky abstractions, parameter bloat, nested conditions, stringly typed code, TOCTOU, and no-op updates. Suitable for PR reviews in all languages.

## Table of Contents

- [Code Reuse Review](#code-reuse-review)
- [Parameter Bloat](#parameter-bloat)
- [Leaky Abstractions](#leaky-abstractions)
- [Stringly Typed](#stringly-typed)
- [Nested Conditional Expressions](#nested-conditional-expressions)
- [Copy-Paste with Variations](#copy-paste-with-variations)
- [No-op Updates](#no-op-updates)
- [TOCTOU Race Conditions](#toctou-race-conditions)
- [Overly Broad Operations](#overly-broad-operations)
- [Redundant State](#redundant-state)
- [Universal Quality Review Checklist](#universal-quality-review-checklist)

---

## Code Reuse Review

Before accepting new code, search the existing codebase for reusable utilities.

### Search for Existing Utility Functions

```python
# ❌ Newly written path joining logic - PathBuilder already exists in the project
def get_config_path(name):
    base = os.environ.get("APP_ROOT", ".")
    return os.path.join(base, "config", name + ".json")

# ✅ Use existing PathBuilder
def get_config_path(name):
    return PathBuilder.config(f"{name}.json")
```

```javascript
// ❌ Custom debounce - lodash or utils/debounce.ts already exists in the project
function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

// ✅ Use existing utility functions
import { debounce } from "@/utils/debounce";
```

**Review Points:**
- Does the new function have the same name or overlapping functionality with an existing utility?
- Can inline logic be extracted as a call to an existing module?
- Check adjacent files and the `shared/utils` directory.

---

## Parameter Bloat

### Ever-growing Function Parameters

```python
# ❌ Adding a parameter for every new requirement
def create_user(name, email, role, team, active, avatar_url, timezone):
    ...

# ✅ Use configuration object / dataclass
@dataclass
class CreateUserParams:
    name: str
    email: str
    role: Role = Role.MEMBER
    team: str | None = None
    active: bool = True
    avatar_url: str | None = None
    timezone: str = "UTC"

def create_user(params: CreateUserParams) -> User:
    ...
```

```typescript
// ❌ 6+ positional parameters
function renderWidget(
  title: string, width: number, height: number,
  theme: string, collapsible: boolean, icon: string
) { ... }

// ✅ Options object pattern
interface WidgetOptions {
  title: string;
  width?: number;
  height?: number;
  theme?: "light" | "dark";
  collapsible?: boolean;
  icon?: string;
}
function renderWidget(options: WidgetOptions) { ... }
```

**Review Points:**
- Are there ≥ 4 function parameters? Consider options object / dataclass.
- Is the new parameter just a boolean flag? Consider enum or strategy pattern.
- Are there mutually exclusive parameters like `enable_x`, `disable_y`?

---

## Leaky Abstractions

### Exposing Internal Implementation Details

```python
# ❌ Returning internal ORM objects - callers are forced to understand SQLAlchemy
def get_users():
    return session.query(User).filter(User.active == True).all()

# ✅ Return domain objects, hiding the persistence layer
def get_active_users() -> list[UserDTO]:
    rows = user_repo.find_active()
    return [UserDTO.from_row(r) for r in rows]
```

```typescript
// ❌ Component receives raw API response structure
<UserCard user="{apiResponse.data.results[0]}"/>

// ✅ Component receives domain type, adapter handles mapping
interface UserSummary {
  displayName: string;
  avatarUrl: string;
}
<UserCard user="{adaptUser(apiResponse)}"/>
```

**Review Points:**
- Does the function return type leak the underlying implementation (ORM, HTTP client, file format)?
- Does the component/function depend on the data structure of external systems?
- Does it break existing abstraction boundaries?

---

## Stringly Typed

### Using Raw Strings Instead of Constants/Enums

```python
# ❌ Magic strings scattered everywhere
if status == "active":
    ...
if role == "admin":
    ...

# ✅ Use enum
class Status(StrEnum):
    ACTIVE = "active"
    SUSPENDED = "suspended"
    ARCHIVED = "archived"

if user.status == Status.ACTIVE:
    ...
```

```typescript
// ❌ Raw string event names - spelling errors won't throw errors
emitter.emit("userCreated", data);
emitter.on("usercreated", handler); // bug: typo

// ✅ Constants or branded type
const Events = {
  USER_CREATED: "userCreated",
  USER_SUSPENDED: "userSuspended",
} as const;
emitter.emit(Events.USER_CREATED, data);
```

**Review Points:**
- Are strings used instead of existing enum/union types?
- Are event names, action types, or status values scattered across multiple files?
- Are string comparisons case-sensitive but unvalidated?

---

## Nested Conditional Expressions

### Ternary Chains and Nested if/else

```python
# ❌ Ternary chain is hard to read
label = (
    "Admin" if role == "admin" else
    "Manager" if role == "manager" else
    "Viewer" if role == "viewer" else
    "Unknown"
)

# ✅ Lookup table or match
ROLE_LABELS = {
    "admin": "Admin",
    "manager": "Manager",
    "viewer": "Viewer",
}
label = ROLE_LABELS.get(role, "Unknown")
```

```typescript
// ❌ Nested ternaries
const bg = isHovered
  ? isSelected ? "blue" : "gray"
  : isSelected ? "navy" : "white";

// ✅ Lookup map
const bgMap: Record<string, string> = {
  "true-true": "blue",
  "true-false": "gray",
  "false-true": "navy",
  "false-false": "white",
};
const bg = bgMap[`${isHovered}-${isSelected}`];
```

```python
# ❌ Nested if for 3+ levels
def process(order):
    if order is not None:
        if order.items:
            for item in order.items:
                if item.price > 0:
                    ...

# ✅ Early return + guard clauses
def process(order):
    if not order or not order.items:
        return
    for item in order.items:
        if item.price <= 0:
            continue
        ...
```

**Review Points:**
- Are ternary expressions nested for ≥ 2 levels?
- Are if/else nested for ≥ 3 levels?
- Can they be replaced with a lookup table, early return, or match?

---

## Copy-Paste with Variations

### Nearly Duplicated Code Blocks

```python
# ❌ Two functions are almost identical, only field names differ
def format_user(user):
    return f"{user.first_name} {user.last_name} ({user.email})"

def format_employee(emp):
    return f"{emp.first_name} {emp.last_name} ({emp.work_email})"

# ✅ Unified abstraction
def format_person(first: str, last: str, email: str) -> str:
    return f"{first} {last} ({email})"
```

```typescript
// ❌ Copy-paste handler with only URL changed
async function deletePost(id: string) {
  await fetch(`/api/posts/${id}`, { method: "DELETE" });
  router.push("/posts");
}
async function deleteComment(id: string) {
  await fetch(`/api/comments/${id}`, { method: "DELETE" });
  router.push("/comments");
}

// ✅ Parameterization
async function deleteResource(resource: string, id: string) {
  await fetch(`/api/${resource}/${id}`, { method: "DELETE" });
  router.push(`/${resource}`);
}
```

**Review Points:**
- Are there ≥ 2 blocks of code that only differ by variable names/URLs/strings?
- Can a parameterized shared function be extracted?
- Can variations be eliminated using a template method or strategy pattern?

---

## No-op Updates

### Unconditionally Triggering State Updates

```typescript
// ❌ Every poll triggers an update - even if data hasn't changed
useEffect(() => {
  const interval = setInterval(() => {
    fetch("/api/status").then(r => r.json()).then(setStatus);
  }, 5000);
  return () => clearInterval(interval);
}, []);

// ✅ Update only when values change
useEffect(() => {
  const interval = setInterval(() => {
    fetch("/api/status")
      .then(r => r.json())
      .then(data => {
        setStatus(prev => isEqual(prev, data) ? prev : data);
      });
  }, 5000);
  return () => clearInterval(interval);
}, []);
```

```python
# ❌ Writing to DB on every loop - even if values haven't changed
for item in items:
    item.status = compute_status(item)
    session.commit()

# ✅ Write only on change
for item in items:
    new_status = compute_status(item)
    if item.status != new_status:
        item.status = new_status
        session.commit()
```

**Review Points:**
- Do polling / interval / event handlers update unconditionally?
- Do wrapper functions respect same-reference returns?
- Do DB writes check for actual changes?

---

## TOCTOU Race Conditions

### Time-of-Check-to-Time-of-Use

```python
# ❌ Check then act - the file might be created/deleted in between
if os.path.exists(path):
    with open(path) as f:
        data = f.read()

# ✅ Act directly + handle exceptions
try:
    with open(path) as f:
        data = f.read()
except FileNotFoundError:
    data = None
```

```python
# ❌ Check balance → Deduct funds, two steps are not atomic
if account.balance >= amount:
    account.balance -= amount

# ✅ Atomic operations or locks
with account.lock:
    if account.balance < amount:
        raise InsufficientFundsError()
    account.balance -= amount
```

```typescript
// ❌ Check-then-act is unsafe in async environments
if (!fileExists(path)) {
  await writeFile(path, content);
}

// ✅ Act directly + catch
try {
  await writeFile(path, content, { flag: "wx" });
} catch (e) {
  if (e.code === "EEXIST") { /* handle */ }
  else throw e;
}
```

**Review Points:**
- Can the `if exists → operate` pattern be replaced with `try operate → catch`?
- Are multi-step state changes enclosed within a transaction/lock?
- Is there an `await` between check and act in async operations?

---

## Overly Broad Operations

### Reading Too Much Data

```python
# ❌ Read entire file just to get the first line
content = Path("log.txt").read_text()
first_line = content.split("\n")[0]

# ✅ Only read what is needed
first_line = Path("log.txt").read_text().split("\n", 1)[0]
# Or a better way: read line by line
with open("log.txt") as f:
    first_line = f.readline()
```

```typescript
// ❌ Load all items then filter
const allItems = await db.query("SELECT * FROM orders");
const pending = allItems.filter(o => o.status === "pending");

// ✅ Filter at the database layer
const pending = await db.query(
  "SELECT * FROM orders WHERE status = ?", ["pending"]
);
```

```python
# ❌ Load entire list to find a single record
users = list(User.objects.all())
user = next(u for u in users if u.id == user_id)

# ✅ Exact query
user = User.objects.get(id=user_id)
```

**Review Points:**
- Are entire collections/files read only to use a small fraction?
- Can filtering be pushed down to the database/storage layer?
- Do API calls support pagination/limit parameters?

---

## Redundant State

### State Can Be Derived

```typescript
// ❌ Storing fullName alongside firstName + lastName
interface User {
  firstName: string;
  lastName: string;
  fullName: string;  // redundant
}

// ✅ fullName is a derived value
interface User {
  firstName: string;
  lastName: string;
}
const fullName = `${user.firstName} ${user.lastName}`;
```

```python
# ❌ Cached values might become stale when source data changes
class Order:
    total: float
    item_count: int       # redundant if len(items) gives the same
    items: list[Item]

# ✅ Derive or use property
class Order:
    items: list[Item]

    @property
    def total(self) -> float:
        return sum(item.price for item in self.items)

    @property
    def item_count(self) -> int:
        return len(self.items)
```

**Review Points:**
- Can any fields be derived from other fields?
- Do cached values have an invalidation mechanism?
- Can observers/effects be replaced with direct calls?

---

## Universal Quality Review Checklist

- [ ] **Code Reuse**: Searched for existing utilities/helpers and avoided reinventing the wheel?
- [ ] **Parameter Count**: Function parameters ≤ 3? If more, used options object / dataclass?
- [ ] **Abstraction Boundaries**: Return types do not expose internal implementation details (ORM, HTTP client, file format)?
- [ ] **Type Safety**: No magic strings replacing existing enum/constant/union types?
- [ ] **Condition Depth**: Nested ternaries ≤ 1 level? Nested if/else ≤ 2 levels?
- [ ] **DRY**: No copy-paste-with-variation (≥ 2 blocks of similar code)?
- [ ] **No-op Protection**: Polling / interval / event handlers have change-detection guards?
- [ ] **TOCTOU**: `if exists → operate` replaced with `try operate → catch`?
- [ ] **Data Precision**: No entire collections/files read just to extract a subset?
- [ ] **Redundant State**: No stored fields that can be derived from other fields?
# Architecture Review Guide

An architecture design review guide to help evaluate whether the code's architecture is reasonable and the design is appropriate.

## SOLID Principles Checklist

### S - Single Responsibility Principle (SRP)

**Checklist:**
- Does this class/module have only one reason to change?
- Do all methods in the class serve the same purpose?
- If describing this class to a non-technical person, can it be explained in a single sentence?

**Identifying Signals in Code Review:**
```
⚠️ Class names contain generalized terms like "And", "Manager", "Handler", "Processor"
⚠️ A class exceeds 200-300 lines of code
⚠️ A class has more than 5-7 public methods
⚠️ Different methods operate on completely different data
```

**Review Questions:**
- "What is this class responsible for? Can it be split up?"
- "If requirement X changes, which methods need to be modified? What about requirement Y?"

### O - Open/Closed Principle (OCP)

**Checklist:**
- When adding new features, does existing code need to be modified?
- Can new behaviors be added through extension (inheritance, composition)?
- Are there extensive if/else or switch statements to handle different types?

**Identifying Signals in Code Review:**
```
⚠️ switch/if-else chains handling different types
⚠️ Adding new features requires modifying core classes
⚠️ Type checking (instanceof, typeof) is scattered throughout the code
```

**Review Questions:**
- "If a new type X needs to be added, which files must be modified?"
- "Will this switch statement grow as new types are added?"

### L - Liskov Substitution Principle (LSP)

**Checklist:**
- Can subclasses completely replace their parent classes without issues?
- Do subclasses alter the expected behavior of parent class methods?
- Do subclasses throw exceptions not declared by the parent class?

**Identifying Signals in Code Review:**
```
⚠️ Explicit type casting
⚠️ Subclass methods throw NotImplementedException
⚠️ Subclass methods have empty implementations or only a return statement
⚠️ Places using the base class require checking for specific types
```

**Review Questions:**
- "If replacing a parent class with a subclass, does the caller code need to be modified?"
- "Does the behavior of this method in the subclass conform to the parent class's contract?"

### I - Interface Segregation Principle (ISP)

**Checklist:**
- Are interfaces small and focused enough?
- Are implementing classes forced to implement methods they don't need?
- Do clients depend on methods they don't use?

**Identifying Signals in Code Review:**
```
⚠️ An interface has more than 5-7 methods
⚠️ Implementing classes have empty methods or throw NotImplementedException
⚠️ Interface names are too broad (IManager, IService)
⚠️ Different clients only use a portion of the interface's methods
```

**Review Questions:**
- "Are all methods in this interface used by every implementing class?"
- "Can this large interface be split into smaller, dedicated interfaces?"

### D - Dependency Inversion Principle (DIP)

**Checklist:**
- Do high-level modules depend on abstractions rather than concrete implementations?
- Is dependency injection used instead of directly instantiating (new) objects?
- Are abstractions defined by high-level modules rather than low-level modules?

**Identifying Signals in Code Review:**
```
⚠️ High-level modules directly instantiate (new) concrete classes of low-level modules
⚠️ Importing concrete implementation classes instead of interfaces/abstract classes
⚠️ Configurations and connection strings are hardcoded in business logic
⚠️ It is difficult to write unit tests for a specific class
```

**Review Questions:**
- "Can the dependencies of this class be mocked during testing?"
- "If the database/API implementation needs to be changed, how many places need to be modified?"

---

## Architecture Anti-patterns Recognition

### Fatal Anti-patterns

| Anti-pattern | Identifying Signal | Impact |
|--------------|--------------------|--------|
| **Big Ball of Mud** | No clear module boundaries; any code can call any other code | Hard to understand, modify, and test |
| **God Object** | A single class takes on too many responsibilities, knows too much, and does too much | High coupling, hard to reuse and test |
| **Spaghetti Code** | Confusing control flow, gotos or deep nesting, hard to trace execution paths | Hard to understand and maintain |
| **Lava Flow** | Ancient code nobody dares to touch, lacking documentation and tests | Accumulation of technical debt |

### Design Anti-patterns

| Anti-pattern | Identifying Signal | Recommendation |
|--------------|--------------------|----------------|
| **Golden Hammer** | Using the same technology/pattern for all problems | Choose the right solution based on the problem |
| **Over-engineering (Gas Factory)** | Solving simple problems with complex solutions, abusing design patterns | YAGNI principle; start simple, then add complexity |
| **Boat Anchor** | Unused code written for "might need it in the future" | Delete unused code, write it only when needed |
| **Copy-Paste Programming** | The same logic appears in multiple places | Extract common methods or modules |

### Review Questions

```markdown
🔴 [blocking] "This class has 2000 lines of code; it is recommended to split it into multiple focused classes."
🟡 [important] "This logic is repeated in 3 places. Consider extracting it into a common method?"
💡 [suggestion] "This switch statement could be replaced with the Strategy Pattern for better scalability."
```

---

## Coupling and Cohesion Evaluation

### Types of Coupling (From Best to Worst)

| Type | Description | Example |
|------|-------------|---------|
| **Message Coupling** ✅ | Passing data through parameters | `calculate(price, quantity)` |
| **Data Coupling** ✅ | Sharing simple data structures | `processOrder(orderDTO)` |
| **Stamp Coupling** ⚠️ | Sharing complex data structures but only using a part | Passing a whole User object but only using 'name' |
| **Control Coupling** ⚠️ | Passing control flags that affect behavior | `process(data, isAdmin=true)` |
| **Common Coupling** ❌ | Sharing global variables | Multiple modules reading/writing the same global state |
| **Content Coupling** ❌ | Directly accessing the internals of another module | Directly manipulating another class's private properties |

### Types of Cohesion (From Best to Worst)

| Type | Description | Quality |
|------|-------------|---------|
| **Functional Cohesion** | All elements contribute to a single task | ✅ Best |
| **Sequential Cohesion** | Output serves as input for the next step | ✅ Good |
| **Communicational Cohesion** | Operations act on the same data | ⚠️ Acceptable |
| **Temporal Cohesion** | Tasks executed at the same time | ⚠️ Poor |
| **Logical Cohesion** | Logically related but functionally different | ❌ Bad |
| **Coincidental Cohesion** | No apparent relationship | ❌ Worst |

### Metric References

```yaml
Coupling Metrics:
  CBO (Coupling Between Objects):
    Good: < 5
    Warning: 5-10
    Danger: > 10

  Ce (Efferent Coupling):
    Description: How many external classes it depends on
    Good: < 7

  Ca (Afferent Coupling):
    Description: How many classes depend on it
    High value means: Modifications have a large impact; needs stability

Cohesion Metrics:
  LCOM4 (Lack of Cohesion of Methods):
    1: Single responsibility ✅
    2-3: May need to be split ⚠️
    >3: Should be split ❌
```

### Review Questions

- "How many other modules does this module depend on? Can this be reduced?"
- "How many other places will be affected by modifying this class?"
- "Do all methods in this class operate on the same data?"

---

## Layered Architecture Review

### Clean Architecture Layers Check

```
┌─────────────────────────────────────┐
│          Frameworks & Drivers       │ ← Outermost layer: Web, DB, UI
├─────────────────────────────────────┤
│          Interface Adapters         │ ← Controllers, Gateways, Presenters
├─────────────────────────────────────┤
│           Application Layer         │ ← Use Cases, Application Services
├─────────────────────────────────────┤
│             Domain Layer            │ ← Entities, Domain Services
└─────────────────────────────────────┘
          ↑ Dependency direction must point inward ↑
```

### Dependency Rule Check

**Core Rule: Source code dependencies must only point inward**

```typescript
// ❌ Violates dependency rule: Domain layer depends on Infrastructure
// domain/User.ts
import { MySQLConnection } from '../infrastructure/database';

// ✅ Correct: Domain layer defines the interface, Infrastructure implements it
// domain/UserRepository.ts (Interface)
interface UserRepository {
  findById(id: string): Promise<User>;
}

// infrastructure/MySQLUserRepository.ts (Implementation)
class MySQLUserRepository implements UserRepository {
  findById(id: string): Promise<User> { /* ... */ }
}
```

### Review Checklist

**Layer Boundary Check:**
- [ ] Does the Domain layer have external dependencies (Database, HTTP, File System)?
- [ ] Does the Application layer directly manipulate the database or call external APIs?
- [ ] Does the Controller contain business logic?
- [ ] Are there cross-layer calls (e.g., UI directly calling the Repository)?

**Separation of Concerns Check:**
- [ ] Is business logic separated from presentation logic?
- [ ] Is data access encapsulated in a dedicated layer?
- [ ] Are configuration and environment-related code centrally managed?

### Review Questions

```markdown
🔴 [blocking] "Domain entities directly import database connections, violating the dependency rule."
🟡 [important] "Controller contains business calculation logic; recommending moving it to the Service layer."
💡 [suggestion] "Consider using dependency injection to decouple these components."
```

---

## Design Patterns Usage Evaluation

### When to Use Design Patterns

| Pattern | Applicable Scenarios | Inapplicable Scenarios |
|---------|----------------------|------------------------|
| **Factory** | Need to create different types of objects; type is determined at runtime | Only one type exists, or the type is fixed and unchanging |
| **Strategy** | Algorithms need to switch at runtime; multiple interchangeable behaviors exist | Only one algorithm exists, or the algorithm won't change |
| **Observer** | One-to-many dependency; state changes need to notify multiple objects | Simple direct calls are sufficient to meet requirements |
| **Singleton** | A globally unique instance is strictly required, such as for configuration management | Objects that can be passed via dependency injection |
| **Decorator** | Need to dynamically add responsibilities; avoiding inheritance explosion | Responsibilities are fixed; no need for dynamic composition |

### Over-engineering Warning Signals

```
⚠️ Patternitis (Pattern Inflammation) Identifying Signals:

1. Simple if/else replaced with Strategy Pattern + Factory + Registry
2. Interfaces with only a single implementation
3. Abstraction layers added for "might need it in the future"
4. Lines of code increase significantly due to pattern application
5. Newcomers take a long time to understand the code structure
```

### Review Principles

```markdown
✅ Correct Use of Patterns:
- Solves actual scalability problems
- Code becomes easier to understand and test
- Adding new features becomes simpler

❌ Overuse of Patterns:
- Using patterns just for the sake of using them
- Adds unnecessary complexity
- Violates the YAGNI principle
```

### Review Questions

- "What specific problem does using this pattern solve?"
- "If this pattern wasn't used, what problems would the code have?"
- "Does the value brought by this abstraction layer outweigh its complexity?"

---

## Scalability Evaluation

### Scalability Checklist

**Functional Scalability:**
- [ ] Does adding new features require modifying core code?
- [ ] Are extension points provided (hooks, plugins, events)?
- [ ] Is configuration externalized (config files, environment variables)?

**Data Scalability:**
- [ ] Does the data model support adding new fields?
- [ ] Has the scenario of data volume growth been considered?
- [ ] Do queries have appropriate indexes?

**Load Scalability:**
- [ ] Can it scale horizontally (adding more instances)?
- [ ] Are there state dependencies (sessions, local caching)?
- [ ] Do database connections use connection pooling?

### Extension Point Design Check

```typescript
// ✅ Good extension design: using events/hooks
class OrderService {
  private hooks: OrderHooks;

  async createOrder(order: Order) {
    await this.hooks.beforeCreate?.(order);
    const result = await this.save(order);
    await this.hooks.afterCreate?.(result);
    return result;
  }
}

// ❌ Poor extension design: hardcoding all behaviors
class OrderService {
  async createOrder(order: Order) {
    await this.sendEmail(order);        // Hardcoded
    await this.updateInventory(order);  // Hardcoded
    await this.notifyWarehouse(order);  // Hardcoded
    return await this.save(order);
  }
}
```

### Review Questions

```markdown
💡 [suggestion] "If new payment methods need to be supported in the future, is this design easy to extend?"
🟡 [important] "The logic here is hardcoded. Consider using configuration or the Strategy Pattern?"
📚 [learning] "An event-driven architecture could make this feature easier to extend."
```

---

## Code Structure Best Practices

### Directory Organization

**Organize by Feature/Domain (Recommended):**
```
src/
├── user/
│   ├── User.ts           (Entity)
│   ├── UserService.ts    (Service)
│   ├── UserRepository.ts (Data Access)
│   └── UserController.ts (API)
├── order/
│   ├── Order.ts
│   ├── OrderService.ts
│   └── ...
└── shared/
    ├── utils/
    └── types/
```

**Organize by Technical Layer (Not Recommended):**
```
src/
├── controllers/    ← Different domains mixed together
│   ├── UserController.ts
│   └── OrderController.ts
├── services/
├── repositories/
└── models/
```

### Naming Convention Check

| Type | Convention | Example |
|------|------------|---------|
| Class Name | PascalCase, Nouns | `UserService`, `OrderRepository` |
| Method Name | camelCase, Verbs | `createUser`, `findOrderById` |
| Interface Name | I-prefix or no prefix | `IUserService` or `UserService` |
| Constant | UPPER_SNAKE_CASE | `MAX_RETRY_COUNT` |
| Private Property | Underscore prefix or none | `_cache` or `#cache` |

### File Size Guidelines

```yaml
Recommended Limits:
  Single file: < 300 lines
  Single function: < 50 lines
  Single class: < 200 lines
  Function parameters: < 4
  Nesting depth: < 4 levels

When exceeding limits:
  - Consider splitting into smaller units
  - Use composition rather than inheritance
  - Extract helper functions or classes
```

### Review Questions

```markdown
🟢 [nit] "Consider splitting this 500-line file by responsibility."
🟡 [important] "It is recommended to organize the directory structure by feature domain rather than technical layer."
💡 [suggestion] "The function name 'process' is not explicit enough. Consider changing it to 'calculateOrderTotal'?"
```

---

## Quick Reference Checklist

### Architecture Review 5-Minute Quick Check

```markdown
□ Is the dependency direction correct? (Outer layers depend on inner layers)
□ Are there circular dependencies?
□ Is core business logic decoupled from the framework/UI/database?
□ Are the SOLID principles followed?
□ Are there obvious anti-patterns?
```

### Red Flag Signals (Must Address)

```markdown
🔴 God Object - A single class exceeds 1000 lines
🔴 Circular Dependency - A → B → C → A
🔴 Domain layer contains framework dependencies
🔴 Hardcoded configurations and secret keys
🔴 External service calls without interfaces
```

### Yellow Flag Signals (Recommended to Address)

```markdown
🟡 Coupling Between Objects (CBO) > 10
🟡 Method parameters exceed 5
🟡 Nesting depth exceeds 4 levels
🟡 Repeated code blocks > 10 lines
🟡 Interfaces with only a single implementation
```

---

## Tools Recommendation

| Tool | Purpose | Language Support |
|------|---------|------------------|
| **SonarQube** | Code quality, coupling analysis | Multi-language |
| **NDepend** | Dependency analysis, architecture rules | .NET |
| **JDepend** | Package dependency analysis | Java |
| **Madge** | Module dependency graph | JavaScript/TypeScript |
| **ESLint** | Code conventions, complexity checks | JavaScript/TypeScript |
| **CodeScene** | Technical debt, hotspot analysis | Multi-language |

---

## Reference Resources

- [Clean Architecture - Uncle Bob](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html)
- [SOLID Principles in Code Review - JetBrains](https://blog.jetbrains.com/upsource/2015/08/31/what-to-look-for-in-a-code-review-solid-principles-2/)
- [Software Architecture Anti-Patterns](https://medium.com/@christophnissle/anti-patterns-in-software-architecture-3c8970c9c4f5)
- [Coupling and Cohesion in System Design](https://www.geeksforgeeks.org/system-design/coupling-and-cohesion-in-system-design/)
- [Design Patterns - Refactoring Guru](https://refactoring.guru/design-patterns)
````</User></User>
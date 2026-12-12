# 聊天室系统 — UML 设计文档

> 依据 `chat` 项目实际代码（实体类、枚举、Controller/Service、WebSocket 机制）绘制，可直接在 PowerDesigner 中照此建模。
> 配套渲染源文件：`usecase.puml` / `class.puml` / `state.puml`（PlantUML，可粘贴到 planttext.com 或 VSCode PlantUML 插件预览）。

---

## 系统概述

跨端即时通讯系统：单聊、群聊、好友体系。前端 uni-app（H5/微信小程序/App），后端 Spring Boot 多模块（REST + WebSocket），存储 MySQL 8（业务数据）+ Redis（验证码/登出黑名单）+ 阿里云 OSS（图片/头像）+ 阿里云 SMS（dev 环境 Mock）。

数据库 7 张表：`user`、`friend`、`friend_request`、`conversation`、`conversation_member`、`group_info`、`message`。

---

## 1. 用例图

### 1.1 参与者（Actor，4 个）

| 参与者 | 说明 |
| ------ | ---- |
| **游客（Guest）** | 未登录用户，仅可登录/获取验证码；登录成功后成为注册用户 |
| **注册用户（User）** | 已登录用户，使用好友、单聊、群聊、个人中心等全部核心功能 |
| **短信服务（SMS，阿里云 SMS / dev Mock）** | 外部系统，负责下发短信验证码 |
| **对象存储服务（OSS，阿里云 OSS）** | 外部系统，负责图片消息与头像的存储 |

### 1.2 用例清单（11 个）

| 用例 | 参与者 | 说明 |
| ---- | ------ | ---- |
| 手机号验证码登录（首次隐式注册） | 游客 | 校验验证码，`findOrCreateByPhone` 隐式注册，签发 JWT |
| 发送短信验证码 | 游客 / SMS | 验证码存 Redis（5 分钟 TTL） |
| 管理好友（申请-同意制） | 注册用户 | 发申请、同意/拒绝、好友列表 |
| 搜索用户 | 注册用户 | 按关系显示「添加/已申请/已是好友」 |
| 查看好友在线状态 | 注册用户 | 好友列表在线绿点，presence 实时更新 |
| 单聊（收发消息/历史/未读） | 注册用户 | 实时文本/图片、历史分页、未读计数、已读回执 |
| 群聊（创建群/群消息） | 注册用户 | 建群、群消息 |
| 群成员管理（加人/移人/解散） | 注册用户 | 加人任意成员；移人/解散仅群主 |
| 上传文件（图片消息/头像） | 注册用户 / OSS | 前端预检 + 后端 10MB 上限，OSS 存储 |
| 已读回执 | 注册用户 | 打开会话清未读、更新游标、广播已读 |
| 个人中心（头像/昵称/登出） | 注册用户 | 头像上传、昵称修改、登出 |

### 1.3 关系（<<include>> / <<extend>>）

**<<include>>（必须包含）：**

- 手机号验证码登录 `..>` 发送短信验证码
- 管理好友 `..>` 搜索用户
- 管理好友 `..>` 查看好友在线状态
- 单聊 `..>` 已读回执

**<<extend>>（可选扩展）：**

- 单聊 `<..` 上传文件（发图片消息时）
- 群聊 `<..` 群成员管理（管理群成员时）
- 个人中心 `<..` 上传文件（上传头像时）

### 1.4 图

```plantuml
@startuml
left to right direction
skinparam actorStyle awesome

actor "游客" as Guest
actor "注册用户" as User
actor "短信服务\n(阿里云SMS/Mock)" as SMS
actor "对象存储服务\n(阿里云OSS)" as OSS

rectangle "聊天室系统" {
  usecase "手机号验证码登录\n(首次隐式注册)" as UC_Login
  usecase "发送短信验证码" as UC_Sms
  usecase "管理好友\n(申请-同意制)" as UC_Friend
  usecase "搜索用户" as UC_Search
  usecase "查看好友在线状态" as UC_Presence
  usecase "单聊\n(收发消息/历史/未读)" as UC_Chat
  usecase "群聊\n(创建群/群消息)" as UC_Group
  usecase "群成员管理\n(加人/移人/解散)" as UC_GroupMember
  usecase "上传文件\n(图片消息/头像)" as UC_Upload
  usecase "已读回执" as UC_Read
  usecase "个人中心\n(头像/昵称/登出)" as UC_Profile
}

Guest --> UC_Login
Guest --> UC_Sms

User --> UC_Friend
User --> UC_Chat
User --> UC_Group
User --> UC_Profile

UC_Login ..> UC_Sms : <<include>>
UC_Friend ..> UC_Search : <<include>>
UC_Friend ..> UC_Presence : <<include>>
UC_Chat ..> UC_Read : <<include>>

UC_Chat <.. UC_Upload : <<extend>>
UC_Group <.. UC_GroupMember : <<extend>>
UC_Profile <.. UC_Upload : <<extend>>

SMS --> UC_Sms
OSS --> UC_Upload

note right of Guest : 登录成功后\n成为注册用户
@enduml
```

---

## 2. 类图（数据模型）

### 2.1 类清单

**抽象基类 `BaseEntity`**（设计层抽取，代码中通过 MyBatis-Plus `@TableId` / `@TableField(fill)` / `@TableLogic` 在各实体分别声明公共字段）：

- `id : Long`（主键自增）
- `createdAt : LocalDateTime`
- `updatedAt : LocalDateTime`
- `deleted : Integer`（逻辑删除，1=已删）

**7 个实体类（均继承 BaseEntity）：**

| 类 | 关键字段 | 说明 |
| -- | -------- | ---- |
| `User` | phone(唯一)、nickname、avatar、status(1正常/0禁用)、lastLoginAt | 用户 |
| `Friend` | userId、friendId、remark | 好友关系（user_id < friend_id 唯一一行） |
| `FriendRequest` | fromUserId、toUserId、message、status(0/1/2)、handledAt | 好友申请 |
| `Conversation` | type(1单聊/2群聊)、groupId、lastMessageId、lastMessageAt | 会话（单/群统一） |
| `GroupInfo` | name、avatar、ownerId、announcement | 群信息 |
| `ConversationMember` | conversationId、userId、role(1群主/2成员)、unreadCount、lastReadMessageId、joinedAt | 会话成员（含未读/已读游标） |
| `Message` | conversationId、senderId、type(1文本/2图片)、content | 消息 |

**4 个枚举类：**

| 枚举 | 值 |
| ---- | -- |
| `FriendRequestStatus` | PENDING(0 待处理)、ACCEPTED(1 已同意)、REJECTED(2 已拒绝) |
| `ConversationType` | SINGLE(1 单聊)、GROUP(2 群聊) |
| `MemberRole` | OWNER(1 群主)、MEMBER(2 成员) |
| `MessageType` | TEXT(1 文本)、IMAGE(2 图片) |

### 2.2 关联关系（含多重性）

| 关系 | 多重性 | 说明 |
| ---- | ------ | ---- |
| User — FriendRequest（发起） | 1 : 0..* | `fromUserId` |
| User — FriendRequest（接收） | 1 : 0..* | `toUserId` |
| User — Friend（好友端） | 1 : 0..* × 2 | `userId` / `friendId`，合起来实现 **User↔User 多对多好友关系** |
| User — Message（发送） | 1 : 0..* | `senderId` |
| User — ConversationMember（加入） | 1 : 0..* | `userId` |
| User — GroupInfo（群主） | 1 : 0..* | `ownerId` |
| GroupInfo — Conversation（群会话） | 1 : 0..1 | `groupId` |
| Conversation — ConversationMember | 1 : 0..* | 会话包含成员 |
| Conversation — Message | 1 : 0..* | 会话包含消息 |

**关系类型覆盖：**
- **一对多**：User—Message、User—FriendRequest、User—Friend、User—ConversationMember、User—GroupInfo、Conversation—Message、Conversation—ConversationMember、GroupInfo—Conversation
- **多对多**：User ↔ User「好友关系」（经 Friend 表规范化，user_id < friend_id 唯一一行）；User ↔ Conversation（经 ConversationMember 实现）
- **继承**：7 个实体继承自 BaseEntity
- **依赖**：FriendRequest → FriendRequestStatus、Conversation → ConversationType、ConversationMember → MemberRole、Message → MessageType

### 2.3 图（Mermaid，VSCode/GitHub 可直接预览）

```mermaid
classDiagram
    class BaseEntity {
        <<abstract>>
        +Long id
        +LocalDateTime createdAt
        +LocalDateTime updatedAt
        +Integer deleted
    }
    class User {
        +String phone
        +String nickname
        +String avatar
        +Integer status
        +LocalDateTime lastLoginAt
    }
    class Friend {
        +Long userId
        +Long friendId
        +String remark
    }
    class FriendRequest {
        +Long fromUserId
        +Long toUserId
        +String message
        +Integer status
        +LocalDateTime handledAt
    }
    class Conversation {
        +Integer type
        +Long groupId
        +Long lastMessageId
        +LocalDateTime lastMessageAt
    }
    class GroupInfo {
        +String name
        +String avatar
        +Long ownerId
        +String announcement
    }
    class ConversationMember {
        +Long conversationId
        +Long userId
        +Integer role
        +Integer unreadCount
        +Long lastReadMessageId
        +LocalDateTime joinedAt
    }
    class Message {
        +Long conversationId
        +Long senderId
        +Integer type
        +String content
    }
    class FriendRequestStatus {
        <<enumeration>>
        PENDING
        ACCEPTED
        REJECTED
    }
    class ConversationType {
        <<enumeration>>
        SINGLE
        GROUP
    }
    class MemberRole {
        <<enumeration>>
        OWNER
        MEMBER
    }
    class MessageType {
        <<enumeration>>
        TEXT
        IMAGE
    }

    BaseEntity <|-- User
    BaseEntity <|-- Friend
    BaseEntity <|-- FriendRequest
    BaseEntity <|-- Conversation
    BaseEntity <|-- GroupInfo
    BaseEntity <|-- ConversationMember
    BaseEntity <|-- Message

    User "1" --> "0..*" FriendRequest : 发起(fromUserId)
    User "1" --> "0..*" FriendRequest : 接收(toUserId)
    User "1" --> "0..*" Friend : userId
    User "1" --> "0..*" Friend : friendId
    User "1" --> "0..*" Message : 发送(senderId)
    User "1" --> "0..*" ConversationMember : 加入(userId)
    User "1" --> "0..*" GroupInfo : 群主(ownerId)

    GroupInfo "1" --> "0..1" Conversation : 群会话(groupId)
    Conversation "1" --> "0..*" ConversationMember : 包含成员
    Conversation "1" --> "0..*" Message : 包含消息

    FriendRequest ..> FriendRequestStatus : status
    Conversation ..> ConversationType : type
    ConversationMember ..> MemberRole : role
    Message ..> MessageType : type
```

### 2.4 图（PlantUML）

```plantuml
@startuml
skinparam classAttributeIconSize 0

abstract class BaseEntity {
  + Long id
  + LocalDateTime createdAt
  + LocalDateTime updatedAt
  + Integer deleted
}

class User {
  + String phone
  + String nickname
  + String avatar
  + Integer status
  + LocalDateTime lastLoginAt
}

class Friend {
  + Long userId
  + Long friendId
  + String remark
}

class FriendRequest {
  + Long fromUserId
  + Long toUserId
  + String message
  + Integer status
  + LocalDateTime handledAt
}

class Conversation {
  + Integer type
  + Long groupId
  + Long lastMessageId
  + LocalDateTime lastMessageAt
}

class GroupInfo {
  + String name
  + String avatar
  + Long ownerId
  + String announcement
}

class ConversationMember {
  + Long conversationId
  + Long userId
  + Integer role
  + Integer unreadCount
  + Long lastReadMessageId
  + LocalDateTime joinedAt
}

class Message {
  + Long conversationId
  + Long senderId
  + Integer type
  + String content
}

enum FriendRequestStatus { PENDING(0) ACCEPTED(1) REJECTED(2) }
enum ConversationType { SINGLE(1) GROUP(2) }
enum MemberRole { OWNER(1) MEMBER(2) }
enum MessageType { TEXT(1) IMAGE(2) }

BaseEntity <|-- User
BaseEntity <|-- Friend
BaseEntity <|-- FriendRequest
BaseEntity <|-- Conversation
BaseEntity <|-- GroupInfo
BaseEntity <|-- ConversationMember
BaseEntity <|-- Message

User "1" --> "0..*" FriendRequest : 发起(fromUserId)
User "1" --> "0..*" FriendRequest : 接收(toUserId)
User "1" --> "0..*" Friend : userId
User "1" --> "0..*" Friend : friendId
User "1" --> "0..*" Message : 发送(senderId)
User "1" --> "0..*" ConversationMember : 加入(userId)
User "1" --> "0..*" GroupInfo : 群主(ownerId)

GroupInfo "1" --> "0..1" Conversation : 群会话(groupId)
Conversation "1" --> "0..*" ConversationMember : 包含成员
Conversation "1" --> "0..*" Message : 包含消息

FriendRequest ..> FriendRequestStatus : status
Conversation ..> ConversationType : type
ConversationMember ..> MemberRole : role
Message ..> MessageType : type

note "User 与 User 之间为多对多好友关系，\n规范化后由 friend 表存储(user_id < friend_id 唯一一行)" as N1
@enduml
```

---

## 3. 状态图

### 3.1 关键对象：好友在线状态（User Presence / WebSocket 连接状态）

「在线状态」是即时通讯系统的核心功能（好友列表实时绿点），由 `WsSessionManager`（register/unregister/isOnline）与前端 `useWebSocket`（3s 自动重连）共同驱动，具备清晰的状态机语义。

| 状态 | 含义 |
| ---- | ---- |
| 离线（Offline） | 初始状态，未建立连接 |
| 连接中（Connecting） | 已发起 WebSocket 连接，握手鉴权中 |
| 在线（Online） | 握手成功，会话已注册，广播 presence(online=true) |
| 重连中（Reconnecting） | 网络中断，按 3s 定时自动重连 |

### 3.2 转换与触发事件

| 源状态 → 目标状态 | 触发事件 |
| ----------------- | -------- |
| 初始 → 离线 | 系统启动 |
| 离线 → 连接中 | 打开应用/登录成功，发起 WS 连接 `ws?token=` |
| 连接中 → 在线 | 握手鉴权成功（`afterConnectionEstablished` → register + 广播在线） |
| 连接中 → 离线 | 握手鉴权失败 / token 失效 |
| 在线 → 重连中 | 网络中断 / 连接断开 |
| 重连中 → 在线 | 3s 自动重连成功 |
| 重连中 → 离线 | 重连失败 / 主动登出 |
| 在线 → 离线 | 主动登出 / 关闭应用（`afterConnectionClosed` → unregister + 广播离线） |

### 3.3 图（Mermaid）

```mermaid
stateDiagram-v2
    [*] --> 离线
    离线 --> 连接中 : 打开应用/登录成功\n发起WS连接(ws?token=)
    连接中 --> 在线 : 握手鉴权成功\nafterConnectionEstablished
    连接中 --> 离线 : 鉴权失败/token失效
    在线 --> 重连中 : 网络中断/连接断开
    重连中 --> 在线 : 3s自动重连成功
    重连中 --> 离线 : 重连失败/主动登出
    在线 --> 离线 : 主动登出/关闭应用\nafterConnectionClosed
```

### 3.4 图（PlantUML）

```plantuml
@startuml
state "离线" as Offline
state "连接中" as Connecting
state "在线" as Online
state "重连中" as Reconnecting

[*] --> Offline
Offline --> Connecting : 打开应用/登录成功\n发起WS连接(ws?token=)
Connecting --> Online : 握手鉴权成功\nafterConnectionEstablished
Connecting --> Offline : 鉴权失败/token失效
Online --> Reconnecting : 网络中断/连接断开
Reconnecting --> Online : 3s自动重连成功
Reconnecting --> Offline : 重连失败/主动登出
Online --> Offline : 主动登出/关闭应用\nafterConnectionClosed
@enduml
```

### 3.5 补充：好友申请状态机（3 状态，对应「审核状态」类对象）

作为与「文章审核状态」最贴近的业务对象，一并给出（状态数 3，故作为补充，主体用上节 4 状态的在线状态机）。

| 状态 | 触发事件 |
| ---- | -------- |
| 待处理 PENDING(0) | 申请人提交好友申请 |
| 已同意 ACCEPTED(1) | 接收人点击同意（同时写入 friend 表建立好友关系） |
| 已拒绝 REJECTED(2) | 接收人点击拒绝 |

```mermaid
stateDiagram-v2
    [*] --> 待处理PENDING : 提交好友申请
    待处理PENDING --> 已同意ACCEPTED : 接收人同意(写入friend表)
    待处理PENDING --> 已拒绝REJECTED : 接收人拒绝
    已同意ACCEPTED --> [*]
    已拒绝REJECTED --> [*]
```

---

## 4. PowerDesigner 绘制要点

1. **新建 OOM（Object-Oriented Model）**，用例图、类图、状态图均在 OOM 内创建对应 Diagram。
2. **用例图**：4 个 Actor + 11 个 Use Case；`<<include>>` 用「Dependency」并把 Stereotype 设为 `include`，`<<extend>>` 同理设为 `extend`；方向按 1.3/1.4 标注。
3. **类图**：先建 1 个抽象类 `BaseEntity`（勾选 Abstract），再建 7 个实体类 + 4 个 `<<enumeration>>`；用「Generalization」连接实体→BaseEntity；用「Association」连接并填写多重性（1、0..*、0..1）；用「Dependency」连接实体→枚举（Stereotype 可留空或标 `use`）。
4. **状态图**：状态机挂到 `User`（在线状态）与 `FriendRequest`（申请状态）类上；每个 Transition 填 Trigger/Event（触发事件）。

> 注：本机未检测到 PowerDesigner 安装（未找到 SAP/Sybase/PowerDesigner 可执行文件）。如需直接可打开的 `.oom` 文件，请告知 PowerDesigner 版本，我可代为生成对应的 XML 模型文件。

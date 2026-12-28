/*
 * Minimal audited subset of the Vulkan 1.0 C ABI needed by plasma_linux.c.
 *
 * The shim resolves Vulkan entry points at runtime with dlopen/dlsym and must
 * compile without system Vulkan headers. Every struct layout below is checked
 * with static_assert against the Khronos vulkan_core.h ABI on LP64 platforms.
 */
#ifndef PLASMA_VK_MIN_H
#define PLASMA_VK_MIN_H

#include <assert.h>
#include <stddef.h>
#include <stdint.h>

/* --- Handles -------------------------------------------------------------- */

typedef struct VkInstance_T *VkInstance;
typedef struct VkPhysicalDevice_T *VkPhysicalDevice;
typedef struct VkDevice_T *VkDevice;
typedef struct VkQueue_T *VkQueue;
typedef struct VkCommandBuffer_T *VkCommandBuffer;

typedef uint64_t VkImage;
typedef uint64_t VkImageView;
typedef uint64_t VkDeviceMemory;
typedef uint64_t VkBuffer;
typedef uint64_t VkBufferView;
typedef uint64_t VkFramebuffer;
typedef uint64_t VkRenderPass;
typedef uint64_t VkShaderModule;
typedef uint64_t VkPipelineLayout;
typedef uint64_t VkPipeline;
typedef uint64_t VkPipelineCache;
typedef uint64_t VkDescriptorSetLayout;
typedef uint64_t VkDescriptorPool;
typedef uint64_t VkDescriptorSet;
typedef uint64_t VkSampler;
typedef uint64_t VkCommandPool;
typedef uint64_t VkFence;
typedef uint64_t VkSemaphore;

#define VK_NULL_HANDLE 0
#define VK_TRUE 1u
#define VK_FALSE 0u

/* --- Scalar aliases ------------------------------------------------------- */

typedef uint32_t VkBool32;
typedef uint32_t VkFlags;
typedef uint64_t VkDeviceSize;
typedef int32_t VkResult;
#define VK_SUCCESS 0
#define VK_API_VERSION_1_0 0x00400000u

/* --- Enumerations and flags ---------------------------------------------- */

/* VkStructureType */
#define VK_STRUCTURE_TYPE_APPLICATION_INFO 0u
#define VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO 1u
#define VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO 2u
#define VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO 3u
#define VK_STRUCTURE_TYPE_SUBMIT_INFO 4u
#define VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO 5u
#define VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO 12u
#define VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO 14u
#define VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO 15u
#define VK_STRUCTURE_TYPE_SHADER_MODULE_CREATE_INFO 16u
#define VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO 18u
#define VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO 19u
#define VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO 20u
#define VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO 22u
#define VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO 23u
#define VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO 24u
#define VK_STRUCTURE_TYPE_PIPELINE_DEPTH_STENCIL_STATE_CREATE_INFO 25u
#define VK_STRUCTURE_TYPE_PIPELINE_COLOR_BLEND_STATE_CREATE_INFO 26u
#define VK_STRUCTURE_TYPE_PIPELINE_DYNAMIC_STATE_CREATE_INFO 27u
#define VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO 28u
#define VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO 30u
#define VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO 31u
#define VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO 32u
#define VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO 33u
#define VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO 34u
#define VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET 35u
#define VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO 37u
#define VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO 38u
#define VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO 39u
#define VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO 40u
#define VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO 42u
#define VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO 43u
#define VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER 45u

/* VkImageLayout */
#define VK_IMAGE_LAYOUT_UNDEFINED 0u
#define VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL 2u
#define VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL 3u
#define VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL 5u
#define VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL 6u
#define VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL 7u

/* VkFormat */
#define VK_FORMAT_R8G8B8A8_UNORM 37u
#define VK_FORMAT_R8G8B8A8_SRGB 43u
#define VK_FORMAT_R32G32B32_SFLOAT 106u
#define VK_FORMAT_D32_SFLOAT 126u

/* VkImageType / tiling / view type / samples */
#define VK_IMAGE_TYPE_2D 1u
#define VK_IMAGE_TILING_OPTIMAL 0u
#define VK_SAMPLE_COUNT_1_BIT 1u
#define VK_IMAGE_VIEW_TYPE_2D 1u

/* VkImageUsageFlagBits */
#define VK_IMAGE_USAGE_TRANSFER_SRC_BIT 0x00000001u
#define VK_IMAGE_USAGE_TRANSFER_DST_BIT 0x00000002u
#define VK_IMAGE_USAGE_SAMPLED_BIT 0x00000004u
#define VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT 0x00000010u
#define VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT 0x00000020u

/* VkImageAspectFlagBits */
#define VK_IMAGE_ASPECT_COLOR_BIT 0x00000001u
#define VK_IMAGE_ASPECT_DEPTH_BIT 0x00000002u

/* VkSharingMode */
#define VK_SHARING_MODE_EXCLUSIVE 0u

/* VkQueueFlagBits */
#define VK_QUEUE_GRAPHICS_BIT 0x00000001u
#define VK_QUEUE_FAMILY_IGNORED 0xFFFFFFFFu

/* VkShaderStageFlagBits */
#define VK_SHADER_STAGE_VERTEX_BIT 0x00000001u
#define VK_SHADER_STAGE_FRAGMENT_BIT 0x00000010u
#define VK_SHADER_STAGE_ALL_GRAPHICS 0x0000001Fu

/* VkPipelineStageFlagBits */
#define VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT 0x00000001u
#define VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT 0x00000080u
#define VK_PIPELINE_STAGE_EARLY_FRAGMENT_TESTS_BIT 0x00000100u
#define VK_PIPELINE_STAGE_LATE_FRAGMENT_TESTS_BIT 0x00000200u
#define VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT 0x00000400u
#define VK_PIPELINE_STAGE_TRANSFER_BIT 0x00001000u

/* VkAccessFlagBits */
#define VK_ACCESS_SHADER_READ_BIT 0x00000020u
#define VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT 0x00000100u
#define VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_READ_BIT 0x00000200u
#define VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT 0x00000400u
#define VK_ACCESS_TRANSFER_READ_BIT 0x00000800u
#define VK_ACCESS_TRANSFER_WRITE_BIT 0x00001000u

/* VkBufferUsageFlagBits */
#define VK_BUFFER_USAGE_TRANSFER_SRC_BIT 0x00000001u
#define VK_BUFFER_USAGE_TRANSFER_DST_BIT 0x00000002u
#define VK_BUFFER_USAGE_STORAGE_BUFFER_BIT 0x00000020u
#define VK_BUFFER_USAGE_VERTEX_BUFFER_BIT 0x00000080u

/* VkMemoryPropertyFlagBits */
#define VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT 0x00000001u
#define VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT 0x00000002u
#define VK_MEMORY_PROPERTY_HOST_COHERENT_BIT 0x00000004u

/* Rasterization */
#define VK_POLYGON_MODE_FILL 0u
#define VK_CULL_MODE_NONE 0u
#define VK_CULL_MODE_BACK_BIT 0x00000002u
#define VK_FRONT_FACE_COUNTER_CLOCKWISE 0u
#define VK_FRONT_FACE_CLOCKWISE 1u

/* Depth/stencil */
#define VK_COMPARE_OP_NEVER 0u
#define VK_COMPARE_OP_LESS 1u
#define VK_COMPARE_OP_EQUAL 2u
#define VK_COMPARE_OP_LESS_OR_EQUAL 3u
#define VK_COMPARE_OP_GREATER 4u
#define VK_COMPARE_OP_NOT_EQUAL 5u
#define VK_COMPARE_OP_GREATER_OR_EQUAL 6u
#define VK_COMPARE_OP_ALWAYS 7u

/* Vertex input */
#define VK_VERTEX_INPUT_RATE_VERTEX 0u

/* Blending */
#define VK_BLEND_FACTOR_ZERO 0u
#define VK_BLEND_FACTOR_ONE 1u
#define VK_BLEND_FACTOR_SRC_ALPHA 6u
#define VK_BLEND_FACTOR_ONE_MINUS_SRC_ALPHA 7u
#define VK_BLEND_OP_ADD 0u
#define VK_COLOR_COMPONENT_R_BIT 0x1u
#define VK_COLOR_COMPONENT_G_BIT 0x2u
#define VK_COLOR_COMPONENT_B_BIT 0x4u
#define VK_COLOR_COMPONENT_A_BIT 0x8u

/* VkDynamicState */
#define VK_DYNAMIC_STATE_VIEWPORT 0u
#define VK_DYNAMIC_STATE_SCISSOR 1u

/* Topology */
#define VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST 3u

/* Load/store ops */
#define VK_ATTACHMENT_LOAD_OP_CLEAR 1u
#define VK_ATTACHMENT_LOAD_OP_DONT_CARE 2u
#define VK_ATTACHMENT_STORE_OP_STORE 0u
#define VK_ATTACHMENT_STORE_OP_DONT_CARE 1u

/* Descriptor types */
#define VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER 1u
#define VK_DESCRIPTOR_TYPE_STORAGE_BUFFER 7u

/* Samplers */
#define VK_FILTER_NEAREST 0u
#define VK_FILTER_LINEAR 1u
#define VK_SAMPLER_MIPMAP_MODE_NEAREST 0u
#define VK_SAMPLER_ADDRESS_MODE_REPEAT 0u
#define VK_SAMPLER_ADDRESS_MODE_MIRRORED_REPEAT 1u
#define VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE 2u

/* Command buffers and subpasses */
#define VK_COMMAND_BUFFER_LEVEL_PRIMARY 0u
#define VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT 0x00000001u
#define VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT 0x00000002u
#define VK_SUBPASS_CONTENTS_INLINE 0u
#define VK_SUBPASS_EXTERNAL 0xFFFFFFFFu

/* --- Structs -------------------------------------------------------------- */

typedef struct VkExtent3D {
    uint32_t width;
    uint32_t height;
    uint32_t depth;
} VkExtent3D;

typedef struct VkExtent2D {
    uint32_t width;
    uint32_t height;
} VkExtent2D;

typedef struct VkOffset2D {
    int32_t x;
    int32_t y;
} VkOffset2D;

typedef struct VkRect2D {
    VkOffset2D offset;
    VkExtent2D extent;
} VkRect2D;

typedef struct VkViewport {
    float x;
    float y;
    float width;
    float height;
    float minDepth;
    float maxDepth;
} VkViewport;

typedef struct VkApplicationInfo {
    uint32_t sType;
    const void *pNext;
    const char *pApplicationName;
    uint32_t applicationVersion;
    const char *pEngineName;
    uint32_t engineVersion;
    uint32_t apiVersion;
} VkApplicationInfo;

typedef struct VkInstanceCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    const VkApplicationInfo *pApplicationInfo;
    uint32_t enabledLayerCount;
    const char *const *ppEnabledLayerNames;
    uint32_t enabledExtensionCount;
    const char *const *ppEnabledExtensionNames;
} VkInstanceCreateInfo;

typedef struct VkDeviceQueueCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t queueFamilyIndex;
    uint32_t queueCount;
    const float *pQueuePriorities;
} VkDeviceQueueCreateInfo;

/* 55 VkBool32 values; index 25 is vertexPipelineStoresAndAtomics. */
typedef struct VkPhysicalDeviceFeatures {
    VkBool32 features[55];
} VkPhysicalDeviceFeatures;

typedef struct VkDeviceCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t queueCreateInfoCount;
    const VkDeviceQueueCreateInfo *pQueueCreateInfos;
    uint32_t enabledLayerCount;
    const char *const *ppEnabledLayerNames;
    uint32_t enabledExtensionCount;
    const char *const *ppEnabledExtensionNames;
    const VkPhysicalDeviceFeatures *pEnabledFeatures;
} VkDeviceCreateInfo;

typedef struct VkQueueFamilyProperties {
    uint32_t queueFlags;
    uint32_t queueCount;
    uint32_t timestampValidBits;
    VkExtent3D minImageTransferGranularity;
} VkQueueFamilyProperties;

#define VK_MAX_MEMORY_TYPES 32u
#define VK_MAX_MEMORY_HEAPS 16u

typedef struct VkMemoryType {
    uint32_t propertyFlags;
    uint32_t heapIndex;
} VkMemoryType;

typedef struct VkMemoryHeap {
    VkDeviceSize size;
    uint32_t flags;
} VkMemoryHeap;

typedef struct VkPhysicalDeviceMemoryProperties {
    uint32_t memoryTypeCount;
    VkMemoryType memoryTypes[VK_MAX_MEMORY_TYPES];
    uint32_t memoryHeapCount;
    VkMemoryHeap memoryHeaps[VK_MAX_MEMORY_HEAPS];
} VkPhysicalDeviceMemoryProperties;

typedef struct VkMemoryAllocateInfo {
    uint32_t sType;
    const void *pNext;
    VkDeviceSize allocationSize;
    uint32_t memoryTypeIndex;
} VkMemoryAllocateInfo;

typedef struct VkMemoryRequirements {
    VkDeviceSize size;
    VkDeviceSize alignment;
    uint32_t memoryTypeBits;
} VkMemoryRequirements;

typedef struct VkBufferCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    VkDeviceSize size;
    uint32_t usage;
    uint32_t sharingMode;
    uint32_t queueFamilyIndexCount;
    const uint32_t *pQueueFamilyIndices;
} VkBufferCreateInfo;

typedef struct VkImageCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t imageType;
    uint32_t format;
    VkExtent3D extent;
    uint32_t mipLevels;
    uint32_t arrayLayers;
    uint32_t samples;
    uint32_t tiling;
    uint32_t usage;
    uint32_t sharingMode;
    uint32_t queueFamilyIndexCount;
    const uint32_t *pQueueFamilyIndices;
    uint32_t initialLayout;
} VkImageCreateInfo;

typedef struct VkComponentMapping {
    uint32_t r;
    uint32_t g;
    uint32_t b;
    uint32_t a;
} VkComponentMapping;

typedef struct VkImageSubresourceRange {
    uint32_t aspectMask;
    uint32_t baseMipLevel;
    uint32_t levelCount;
    uint32_t baseArrayLayer;
    uint32_t layerCount;
} VkImageSubresourceRange;

typedef struct VkImageViewCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    VkImage image;
    uint32_t viewType;
    uint32_t format;
    VkComponentMapping components;
    VkImageSubresourceRange subresourceRange;
} VkImageViewCreateInfo;

typedef struct VkImageSubresourceLayers {
    uint32_t aspectMask;
    uint32_t mipLevel;
    uint32_t baseArrayLayer;
    uint32_t layerCount;
} VkImageSubresourceLayers;

typedef struct VkBufferImageCopy {
    VkDeviceSize bufferOffset;
    uint32_t bufferRowLength;
    uint32_t bufferImageHeight;
    VkImageSubresourceLayers imageSubresource;
    int32_t imageOffsetX;
    int32_t imageOffsetY;
    int32_t imageOffsetZ;
    uint32_t imageExtentWidth;
    uint32_t imageExtentHeight;
    uint32_t imageExtentDepth;
} VkBufferImageCopy;

typedef struct VkImageMemoryBarrier {
    uint32_t sType;
    const void *pNext;
    uint32_t srcAccessMask;
    uint32_t dstAccessMask;
    uint32_t oldLayout;
    uint32_t newLayout;
    uint32_t srcQueueFamilyIndex;
    uint32_t dstQueueFamilyIndex;
    VkImage image;
    VkImageSubresourceRange subresourceRange;
} VkImageMemoryBarrier;

typedef struct VkCommandPoolCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t queueFamilyIndex;
} VkCommandPoolCreateInfo;

typedef struct VkCommandBufferAllocateInfo {
    uint32_t sType;
    const void *pNext;
    VkCommandPool commandPool;
    uint32_t level;
    uint32_t commandBufferCount;
} VkCommandBufferAllocateInfo;

typedef struct VkCommandBufferBeginInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    const void *pInheritanceInfo;
} VkCommandBufferBeginInfo;

typedef union VkClearValue {
    float color[4];
    struct {
        float depth;
        uint32_t stencil;
    } depthStencil;
    uint32_t raw[4];
} VkClearValue;

typedef struct VkRenderPassBeginInfo {
    uint32_t sType;
    const void *pNext;
    VkRenderPass renderPass;
    VkFramebuffer framebuffer;
    VkRect2D renderArea;
    uint32_t clearValueCount;
    const VkClearValue *pClearValues;
} VkRenderPassBeginInfo;

typedef struct VkShaderModuleCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    size_t codeSize;
    const uint32_t *pCode;
} VkShaderModuleCreateInfo;

typedef struct VkPipelineShaderStageCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t stage;
    VkShaderModule module;
    const char *pName;
    const void *pSpecializationInfo;
} VkPipelineShaderStageCreateInfo;

typedef struct VkVertexInputBindingDescription {
    uint32_t binding;
    uint32_t stride;
    uint32_t inputRate;
} VkVertexInputBindingDescription;

typedef struct VkVertexInputAttributeDescription {
    uint32_t location;
    uint32_t binding;
    uint32_t format;
    uint32_t offset;
} VkVertexInputAttributeDescription;

typedef struct VkPipelineVertexInputStateCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t vertexBindingDescriptionCount;
    const void *pVertexBindingDescriptions;
    uint32_t vertexAttributeDescriptionCount;
    const void *pVertexAttributeDescriptions;
} VkPipelineVertexInputStateCreateInfo;

typedef struct VkPipelineInputAssemblyStateCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t topology;
    uint32_t primitiveRestartEnable;
} VkPipelineInputAssemblyStateCreateInfo;

typedef struct VkPipelineViewportStateCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t viewportCount;
    const VkViewport *pViewports;
    uint32_t scissorCount;
    const VkRect2D *pScissors;
} VkPipelineViewportStateCreateInfo;

typedef struct VkPipelineRasterizationStateCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t depthClampEnable;
    uint32_t rasterizerDiscardEnable;
    uint32_t polygonMode;
    uint32_t cullMode;
    uint32_t frontFace;
    uint32_t depthBiasEnable;
    float depthBiasConstantFactor;
    float depthBiasClamp;
    float depthBiasSlopeFactor;
    float lineWidth;
} VkPipelineRasterizationStateCreateInfo;

typedef struct VkPipelineMultisampleStateCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t rasterizationSamples;
    uint32_t sampleShadingEnable;
    float minSampleShading;
    const uint32_t *pSampleMask;
    uint32_t alphaToCoverageEnable;
    uint32_t alphaToOneEnable;
} VkPipelineMultisampleStateCreateInfo;

typedef struct VkPipelineColorBlendAttachmentState {
    uint32_t blendEnable;
    uint32_t srcColorBlendFactor;
    uint32_t dstColorBlendFactor;
    uint32_t colorBlendOp;
    uint32_t srcAlphaBlendFactor;
    uint32_t dstAlphaBlendFactor;
    uint32_t alphaBlendOp;
    uint32_t colorWriteMask;
} VkPipelineColorBlendAttachmentState;

typedef struct VkPipelineColorBlendStateCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t logicOpEnable;
    uint32_t logicOp;
    uint32_t attachmentCount;
    const VkPipelineColorBlendAttachmentState *pAttachments;
    float blendConstants[4];
} VkPipelineColorBlendStateCreateInfo;

typedef struct VkPipelineDynamicStateCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t dynamicStateCount;
    const uint32_t *pDynamicStates;
} VkPipelineDynamicStateCreateInfo;

typedef struct VkStencilOpState {
    uint32_t failOp;
    uint32_t passOp;
    uint32_t depthFailOp;
    uint32_t compareOp;
    uint32_t compareMask;
    uint32_t writeMask;
    uint32_t reference;
} VkStencilOpState;

typedef struct VkPipelineDepthStencilStateCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t depthTestEnable;
    uint32_t depthWriteEnable;
    uint32_t depthCompareOp;
    uint32_t depthBoundsTestEnable;
    uint32_t stencilTestEnable;
    VkStencilOpState front;
    VkStencilOpState back;
    float minDepthBounds;
    float maxDepthBounds;
} VkPipelineDepthStencilStateCreateInfo;

typedef struct VkGraphicsPipelineCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t stageCount;
    const VkPipelineShaderStageCreateInfo *pStages;
    const VkPipelineVertexInputStateCreateInfo *pVertexInputState;
    const VkPipelineInputAssemblyStateCreateInfo *pInputAssemblyState;
    const void *pTessellationState;
    const VkPipelineViewportStateCreateInfo *pViewportState;
    const VkPipelineRasterizationStateCreateInfo *pRasterizationState;
    const VkPipelineMultisampleStateCreateInfo *pMultisampleState;
    const void *pDepthStencilState;
    const VkPipelineColorBlendStateCreateInfo *pColorBlendState;
    const VkPipelineDynamicStateCreateInfo *pDynamicState;
    VkPipelineLayout layout;
    VkRenderPass renderPass;
    uint32_t subpass;
    VkPipeline basePipelineHandle;
    int32_t basePipelineIndex;
} VkGraphicsPipelineCreateInfo;

typedef struct VkAttachmentDescription {
    uint32_t flags;
    uint32_t format;
    uint32_t samples;
    uint32_t loadOp;
    uint32_t storeOp;
    uint32_t stencilLoadOp;
    uint32_t stencilStoreOp;
    uint32_t initialLayout;
    uint32_t finalLayout;
} VkAttachmentDescription;

typedef struct VkAttachmentReference {
    uint32_t attachment;
    uint32_t layout;
} VkAttachmentReference;

typedef struct VkSubpassDescription {
    uint32_t flags;
    uint32_t pipelineBindPoint;
    uint32_t inputAttachmentCount;
    const VkAttachmentReference *pInputAttachments;
    uint32_t colorAttachmentCount;
    const VkAttachmentReference *pColorAttachments;
    const VkAttachmentReference *pResolveAttachments;
    const VkAttachmentReference *pDepthStencilAttachment;
    uint32_t preserveAttachmentCount;
    const uint32_t *pPreserveAttachments;
} VkSubpassDescription;

typedef struct VkSubpassDependency {
    uint32_t srcSubpass;
    uint32_t dstSubpass;
    uint32_t srcStageMask;
    uint32_t dstStageMask;
    uint32_t srcAccessMask;
    uint32_t dstAccessMask;
    uint32_t dependencyFlags;
} VkSubpassDependency;

typedef struct VkRenderPassCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t attachmentCount;
    const VkAttachmentDescription *pAttachments;
    uint32_t subpassCount;
    const VkSubpassDescription *pSubpasses;
    uint32_t dependencyCount;
    const VkSubpassDependency *pDependencies;
} VkRenderPassCreateInfo;

typedef struct VkFramebufferCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    VkRenderPass renderPass;
    uint32_t attachmentCount;
    const VkImageView *pAttachments;
    uint32_t width;
    uint32_t height;
    uint32_t layers;
} VkFramebufferCreateInfo;

typedef struct VkDescriptorSetLayoutBinding {
    uint32_t binding;
    uint32_t descriptorType;
    uint32_t descriptorCount;
    uint32_t stageFlags;
    const VkSampler *pImmutableSamplers;
} VkDescriptorSetLayoutBinding;

typedef struct VkDescriptorSetLayoutCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t bindingCount;
    const VkDescriptorSetLayoutBinding *pBindings;
} VkDescriptorSetLayoutCreateInfo;

typedef struct VkPushConstantRange {
    uint32_t stageFlags;
    uint32_t offset;
    uint32_t size;
} VkPushConstantRange;

typedef struct VkPipelineLayoutCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t setLayoutCount;
    const VkDescriptorSetLayout *pSetLayouts;
    uint32_t pushConstantRangeCount;
    const VkPushConstantRange *pPushConstantRanges;
} VkPipelineLayoutCreateInfo;

typedef struct VkDescriptorPoolSize {
    uint32_t type;
    uint32_t descriptorCount;
} VkDescriptorPoolSize;

typedef struct VkDescriptorPoolCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t maxSets;
    uint32_t poolSizeCount;
    const VkDescriptorPoolSize *pPoolSizes;
} VkDescriptorPoolCreateInfo;

typedef struct VkDescriptorSetAllocateInfo {
    uint32_t sType;
    const void *pNext;
    VkDescriptorPool descriptorPool;
    uint32_t descriptorSetCount;
    const VkDescriptorSetLayout *pSetLayouts;
} VkDescriptorSetAllocateInfo;

typedef struct VkDescriptorImageInfo {
    VkSampler sampler;
    VkImageView imageView;
    uint32_t imageLayout;
} VkDescriptorImageInfo;

typedef struct VkDescriptorBufferInfo {
    VkBuffer buffer;
    VkDeviceSize offset;
    VkDeviceSize range;
} VkDescriptorBufferInfo;

typedef struct VkWriteDescriptorSet {
    uint32_t sType;
    const void *pNext;
    VkDescriptorSet dstSet;
    uint32_t dstBinding;
    uint32_t dstArrayElement;
    uint32_t descriptorCount;
    uint32_t descriptorType;
    const VkDescriptorImageInfo *pImageInfo;
    const VkDescriptorBufferInfo *pBufferInfo;
    const VkBufferView *pTexelBufferView;
} VkWriteDescriptorSet;

typedef struct VkSamplerCreateInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t flags;
    uint32_t magFilter;
    uint32_t minFilter;
    uint32_t mipmapMode;
    uint32_t addressModeU;
    uint32_t addressModeV;
    uint32_t addressModeW;
    float mipLodBias;
    uint32_t anisotropyEnable;
    float maxAnisotropy;
    uint32_t compareEnable;
    uint32_t compareOp;
    float minLod;
    float maxLod;
    uint32_t borderColor;
    uint32_t unnormalizedCoordinates;
} VkSamplerCreateInfo;

typedef struct VkSubmitInfo {
    uint32_t sType;
    const void *pNext;
    uint32_t waitSemaphoreCount;
    const VkSemaphore *pWaitSemaphores;
    const uint32_t *pWaitDstStageMask;
    uint32_t commandBufferCount;
    const VkCommandBuffer *pCommandBuffers;
    uint32_t signalSemaphoreCount;
    const VkSemaphore *pSignalSemaphores;
} VkSubmitInfo;

/* --- Layout audits -------------------------------------------------------- */

static_assert(sizeof(VkExtent3D) == 12, "VkExtent3D");
static_assert(sizeof(VkRect2D) == 16, "VkRect2D");
static_assert(sizeof(VkViewport) == 24, "VkViewport");
static_assert(sizeof(VkApplicationInfo) == 48, "VkApplicationInfo");
static_assert(offsetof(VkApplicationInfo, apiVersion) == 44, "VkApplicationInfo.apiVersion");
static_assert(sizeof(VkInstanceCreateInfo) == 64, "VkInstanceCreateInfo");
static_assert(sizeof(VkDeviceQueueCreateInfo) == 40, "VkDeviceQueueCreateInfo");
static_assert(sizeof(VkPhysicalDeviceFeatures) == 220, "VkPhysicalDeviceFeatures");
static_assert(sizeof(VkDeviceCreateInfo) == 72, "VkDeviceCreateInfo");
static_assert(offsetof(VkDeviceCreateInfo, pEnabledFeatures) == 64, "VkDeviceCreateInfo.pEnabledFeatures");
static_assert(sizeof(VkQueueFamilyProperties) == 24, "VkQueueFamilyProperties");
static_assert(sizeof(VkPhysicalDeviceMemoryProperties) == 520, "VkPhysicalDeviceMemoryProperties");
static_assert(offsetof(VkPhysicalDeviceMemoryProperties, memoryTypes) == 4, "memoryTypes offset");
static_assert(offsetof(VkPhysicalDeviceMemoryProperties, memoryHeaps) == 264, "memoryHeaps offset");
static_assert(sizeof(VkMemoryAllocateInfo) == 32, "VkMemoryAllocateInfo");
static_assert(sizeof(VkMemoryRequirements) == 24, "VkMemoryRequirements");
static_assert(sizeof(VkBufferCreateInfo) == 56, "VkBufferCreateInfo");
static_assert(offsetof(VkBufferCreateInfo, pQueueFamilyIndices) == 48, "VkBufferCreateInfo.pQueueFamilyIndices");
static_assert(sizeof(VkImageCreateInfo) == 88, "VkImageCreateInfo");
static_assert(offsetof(VkImageCreateInfo, extent) == 28, "VkImageCreateInfo.extent");
static_assert(offsetof(VkImageCreateInfo, initialLayout) == 80, "VkImageCreateInfo.initialLayout");
static_assert(sizeof(VkImageViewCreateInfo) == 80, "VkImageViewCreateInfo");
static_assert(offsetof(VkImageViewCreateInfo, components) == 40, "VkImageViewCreateInfo.components");
static_assert(offsetof(VkImageViewCreateInfo, subresourceRange) == 56, "VkImageViewCreateInfo.subresourceRange");
static_assert(sizeof(VkImageSubresourceLayers) == 16, "VkImageSubresourceLayers");
static_assert(sizeof(VkBufferImageCopy) == 56, "VkBufferImageCopy");
static_assert(offsetof(VkBufferImageCopy, imageSubresource) == 16, "VkBufferImageCopy.imageSubresource");
static_assert(offsetof(VkBufferImageCopy, imageExtentWidth) == 44, "VkBufferImageCopy.imageExtent");
static_assert(sizeof(VkImageMemoryBarrier) == 72, "VkImageMemoryBarrier");
static_assert(offsetof(VkImageMemoryBarrier, image) == 40, "VkImageMemoryBarrier.image");
static_assert(offsetof(VkImageMemoryBarrier, subresourceRange) == 48, "VkImageMemoryBarrier.subresourceRange");
static_assert(sizeof(VkCommandPoolCreateInfo) == 24, "VkCommandPoolCreateInfo");
static_assert(sizeof(VkCommandBufferAllocateInfo) == 32, "VkCommandBufferAllocateInfo");
static_assert(sizeof(VkCommandBufferBeginInfo) == 32, "VkCommandBufferBeginInfo");
static_assert(sizeof(VkClearValue) == 16, "VkClearValue");
static_assert(sizeof(VkRenderPassBeginInfo) == 64, "VkRenderPassBeginInfo");
static_assert(offsetof(VkRenderPassBeginInfo, renderArea) == 32, "VkRenderPassBeginInfo.renderArea");
static_assert(offsetof(VkRenderPassBeginInfo, pClearValues) == 56, "VkRenderPassBeginInfo.pClearValues");
static_assert(sizeof(VkShaderModuleCreateInfo) == 40, "VkShaderModuleCreateInfo");
static_assert(offsetof(VkShaderModuleCreateInfo, pCode) == 32, "VkShaderModuleCreateInfo.pCode");
static_assert(sizeof(VkPipelineShaderStageCreateInfo) == 48, "VkPipelineShaderStageCreateInfo");
static_assert(sizeof(VkVertexInputBindingDescription) == 12, "VkVertexInputBindingDescription");
static_assert(sizeof(VkVertexInputAttributeDescription) == 16, "VkVertexInputAttributeDescription");
static_assert(sizeof(VkPipelineVertexInputStateCreateInfo) == 48, "VkPipelineVertexInputStateCreateInfo");
static_assert(sizeof(VkPipelineInputAssemblyStateCreateInfo) == 32, "VkPipelineInputAssemblyStateCreateInfo");
static_assert(sizeof(VkPipelineViewportStateCreateInfo) == 48, "VkPipelineViewportStateCreateInfo");
static_assert(sizeof(VkPipelineRasterizationStateCreateInfo) == 64, "VkPipelineRasterizationStateCreateInfo");
static_assert(offsetof(VkPipelineRasterizationStateCreateInfo, depthBiasEnable) == 40, "raster.depthBiasEnable");
static_assert(offsetof(VkPipelineRasterizationStateCreateInfo, lineWidth) == 56, "raster.lineWidth");
static_assert(sizeof(VkPipelineMultisampleStateCreateInfo) == 48, "VkPipelineMultisampleStateCreateInfo");
static_assert(sizeof(VkPipelineColorBlendAttachmentState) == 32, "VkPipelineColorBlendAttachmentState");
static_assert(sizeof(VkPipelineColorBlendStateCreateInfo) == 56, "VkPipelineColorBlendStateCreateInfo");
static_assert(offsetof(VkPipelineColorBlendStateCreateInfo, pAttachments) == 32, "blend.pAttachments");
static_assert(offsetof(VkPipelineColorBlendStateCreateInfo, blendConstants) == 40, "blend.blendConstants");
static_assert(sizeof(VkPipelineDynamicStateCreateInfo) == 32, "VkPipelineDynamicStateCreateInfo");
static_assert(sizeof(VkStencilOpState) == 28, "VkStencilOpState");
static_assert(sizeof(VkPipelineDepthStencilStateCreateInfo) == 104, "VkPipelineDepthStencilStateCreateInfo");
static_assert(offsetof(VkPipelineDepthStencilStateCreateInfo, front) == 40, "depthStencil.front");
static_assert(offsetof(VkPipelineDepthStencilStateCreateInfo, minDepthBounds) == 96, "depthStencil.minDepthBounds");
static_assert(sizeof(VkGraphicsPipelineCreateInfo) == 144, "VkGraphicsPipelineCreateInfo");
static_assert(offsetof(VkGraphicsPipelineCreateInfo, pViewportState) == 56, "graphics.pViewportState");
static_assert(offsetof(VkGraphicsPipelineCreateInfo, pColorBlendState) == 88, "graphics.pColorBlendState");
static_assert(offsetof(VkGraphicsPipelineCreateInfo, pDynamicState) == 96, "graphics.pDynamicState");
static_assert(offsetof(VkGraphicsPipelineCreateInfo, layout) == 104, "graphics.layout");
static_assert(offsetof(VkGraphicsPipelineCreateInfo, renderPass) == 112, "graphics.renderPass");
static_assert(offsetof(VkGraphicsPipelineCreateInfo, subpass) == 120, "graphics.subpass");
static_assert(offsetof(VkGraphicsPipelineCreateInfo, basePipelineHandle) == 128, "graphics.basePipelineHandle");
static_assert(offsetof(VkGraphicsPipelineCreateInfo, basePipelineIndex) == 136, "graphics.basePipelineIndex");
static_assert(sizeof(VkAttachmentDescription) == 36, "VkAttachmentDescription");
static_assert(sizeof(VkAttachmentReference) == 8, "VkAttachmentReference");
static_assert(sizeof(VkSubpassDescription) == 72, "VkSubpassDescription");
static_assert(offsetof(VkSubpassDescription, colorAttachmentCount) == 24, "subpass.colorAttachmentCount");
static_assert(offsetof(VkSubpassDescription, pDepthStencilAttachment) == 48, "subpass.pDepthStencilAttachment");
static_assert(sizeof(VkSubpassDependency) == 28, "VkSubpassDependency");
static_assert(sizeof(VkRenderPassCreateInfo) == 64, "VkRenderPassCreateInfo");
static_assert(sizeof(VkFramebufferCreateInfo) == 64, "VkFramebufferCreateInfo");
static_assert(offsetof(VkFramebufferCreateInfo, layers) == 56, "framebuffer.layers");
static_assert(sizeof(VkDescriptorSetLayoutBinding) == 24, "VkDescriptorSetLayoutBinding");
static_assert(sizeof(VkDescriptorSetLayoutCreateInfo) == 32, "VkDescriptorSetLayoutCreateInfo");
static_assert(sizeof(VkPushConstantRange) == 12, "VkPushConstantRange");
static_assert(sizeof(VkPipelineLayoutCreateInfo) == 48, "VkPipelineLayoutCreateInfo");
static_assert(sizeof(VkDescriptorPoolSize) == 8, "VkDescriptorPoolSize");
static_assert(sizeof(VkDescriptorPoolCreateInfo) == 40, "VkDescriptorPoolCreateInfo");
static_assert(offsetof(VkDescriptorPoolCreateInfo, pPoolSizes) == 32, "pool.pPoolSizes");
static_assert(sizeof(VkDescriptorSetAllocateInfo) == 40, "VkDescriptorSetAllocateInfo");
static_assert(sizeof(VkDescriptorImageInfo) == 24, "VkDescriptorImageInfo");
static_assert(sizeof(VkDescriptorBufferInfo) == 24, "VkDescriptorBufferInfo");
static_assert(sizeof(VkWriteDescriptorSet) == 64, "VkWriteDescriptorSet");
static_assert(offsetof(VkWriteDescriptorSet, pImageInfo) == 40, "write.pImageInfo");
static_assert(offsetof(VkWriteDescriptorSet, pBufferInfo) == 48, "write.pBufferInfo");
static_assert(offsetof(VkWriteDescriptorSet, pTexelBufferView) == 56, "write.pTexelBufferView");
static_assert(sizeof(VkSamplerCreateInfo) == 80, "VkSamplerCreateInfo");
static_assert(offsetof(VkSamplerCreateInfo, magFilter) == 20, "sampler.magFilter");
static_assert(offsetof(VkSamplerCreateInfo, unnormalizedCoordinates) == 76, "sampler.unnormalizedCoordinates");
static_assert(sizeof(VkSubmitInfo) == 72, "VkSubmitInfo");
static_assert(offsetof(VkSubmitInfo, pCommandBuffers) == 48, "submit.pCommandBuffers");
static_assert(offsetof(VkSubmitInfo, pSignalSemaphores) == 64, "submit.pSignalSemaphores");

#endif /* PLASMA_VK_MIN_H */
